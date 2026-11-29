// A soft burst of cute Japanese things wherever you press the Fuji scene, drawn on the GPU
// over the scene. The scene itself is never redrawn, so its own slow motion carries on.
// Each press sends out one faint ring and ten small things: in spring, sakura petals; in
// the other seasons, nigiri sushi, onigiri and daruma, mixed differently for each press. They drift outwards, sink a
// little and fade, all gone within about 1.2 seconds. Nothing flashes: one ring a press,
// and each thing crosses a spot once.

import {
  abs, clamp, cos, floor, fract, length, max, min, mix, mod, picture, pointer, pointerCount, pointers, shader, shapes,
  sin, size, smoothstep, table, values, vec2, vec3, vec4,
} from 'claude-code/shader'

const ITEMS = 10
const LIFE = 1.2
// Pointers the burst follows at once.
const PRESSES = 4
// Half the width of the square each item is drawn in, in points.
const HALF = 20
// The two triangles of that square, as corners.
const CORNER = table([
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
])

// Each item's direction (cos, sin), how far it travels and its size, worked out ahead.
const PATH = table([
  [1.0000, 0.0000, 79.0, 1.00],
  [0.6333, 0.7739, 70.0, 0.88],
  [0.0484, 0.9988, 94.3, 0.86],
  [-0.3264, 0.9452, 62.1, 0.97],
  [-0.6410, 0.7676, 92.4, 1.11],
  [-0.9628, 0.2703, 73.2, 1.15],
  [-0.8300, -0.5578, 75.5, 1.06],
  [-0.0782, -0.9969, 90.8, 0.92],
  [0.5604, -0.8282, 62.5, 0.85],
  [0.8400, -0.5427, 95.2, 0.92],
])
// Each item's starting turn, how fast it spins and its shade.
const SPIN = table([
  [0.0000, -2.0000, 0.500],
  [0.8850, 2.9463, 0.873],
  [1.5223, -1.3881, 0.003],
  [1.9033, 1.4493, 0.789],
  [2.2665, -2.9679, 0.611],
  [2.8679, 1.9248, 0.062],
  [3.7333, -1.0807, 0.972],
  [4.6341, 2.6696, 0.309],
  [5.3073, -2.4864, 0.283],
  [5.7096, 1.0159, 0.981],
])
// 1 in spring, the sakura season, else 0: set by the theme from the season it shows.
const season = values({ spring: [0, 1] })

// What each slot holds outside spring: 1 nigiri sushi, 2 onigiri, 3 a daruma. In spring
// every slot is a sakura petal (0) instead.
const KIND = table([1, 2, 1, 3, 2, 1, 2, 3, 1, 2])

// Every item is drawn from the same three parts, sized per kind, so each costs the same:
// a body (oval), a top (oval, over the body) and a band (box, kept inside the other two).
// Rows by kind: petal, nigiri, onigiri, daruma. A part sized below zero is left out.
// Body: height offset, half-width, half-height, and how much it narrows towards the top.
const BODY = table([
  [0, 6.4, 9.5, 0.45],
  [-3, 12.5, 6, 0],
  [1, 12, 11, 0.62],
  [0, 11, 11, 0.12],
])
// Top: height offset, half-width, half-height.
const TOP = table([
  [-3.5, 3, 4],
  [3.5, 13.5, 4.5],
  [100, 1, 1],
  [2, 6.7, 5.6],
])
// Band: height offset, half-width, half-height.
const BAND = table([
  [0, -5, -5],
  [0, 2.4, 8.5],
  [-7, 5.5, 4],
  [2.6, 3.6, 0.8],
])
const BODY_COLOUR = table([
  [0.92, 0.48, 0.63],
  [1, 0.98, 0.93],
  [1, 0.99, 0.95],
  [0.85, 0.2, 0.18],
])
const TOP_COLOUR = table([
  [0.99, 0.78, 0.85],
  [1, 0.55, 0.38],
  [1, 1, 1],
  [1, 0.95, 0.88],
])
const BAND_COLOUR = table([
  [0, 0, 0],
  [0.17, 0.22, 0.17],
  [0.15, 0.2, 0.15],
  [0.15, 0.12, 0.12],
])

// How far a point is outside an oval of half-width `w` and half-height `h`, roughly in points.
const oval = (q: vec2, w: number, h: number) => (length(vec2(q.x / w, q.y / h)) - 1) * min(w, h)

// How far a point is outside a plain box (negative inside).
const bar = (q: vec2, w: number, h: number) => max(abs(q.x) - w, abs(q.y) - h)

// Soft coverage from a distance, about one point of softening.
const cover = (d: number) => clamp(0.5 - d * 0.6, 0, 1)

// One faint ring a press, widening and fading within 0.6 seconds.
const ring = picture(p => {
  let alpha = 0
  for (const ptr of pointers) {
    const t = ptr.age
    if (ptr.down > 0.5 && t < 0.6) {
      const ringT = t / 0.6
      const a = (1 - smoothstep(0, 2.2, abs(length(vec2(p.point - ptr.at)) - 12 - 58 * ringT))) * 0.45 * (1 - ringT)
      alpha = alpha + a * (1 - alpha)
    }
  }
  return vec4(alpha, alpha, alpha, alpha)
})

// The items: one small square each, so only the pixels under an item do any work.
const items = shapes(
  { count: 6, instances: PRESSES * ITEMS, cover: 1, blend: 'over' },
  (vertex, instance) => {
    const press = floor(instance / ITEMS)
    const i = instance - press * ITEMS
    const ptr = pointer(press)
    const t = ptr.age
    if (press >= pointerCount || ptr.down < 0.5 || t >= LIFE) {
      return { hide: true }
    }
    const path = PATH.at(i)
    const spinRow = SPIN.at(i)
    // Each press starts the mix at a different slot, picked from where it landed.
    const shift = floor(fract(sin(ptr.at.x * 0.0731 + ptr.at.y * 0.1173) * 437.5) * ITEMS)
    const kind = season.spring > 0.5 ? 0 : KIND.at(mod(i + shift, ITEMS))
    const out = 1 - (1 - t / LIFE) * (1 - t / LIFE)
    const dist = path.z * out
    // Items drift outwards, then sink as they slow.
    const centre = vec2(ptr.at.x + path.x * dist, ptr.at.y + path.y * dist - 22 * t * t)
    // Petals tumble; the treats only rock a little, so they stay easy to recognise.
    const spin = kind < 0.5 ? spinRow.x + t * spinRow.y : 0.35 * sin(spinRow.x + t * spinRow.y * 1.5)
    const corner = CORNER.at(vertex)
    const reach = HALF * path.w
    const spot = vec2(centre + corner * reach)
    const fade = 1 - smoothstep(0.55, LIFE, t)
    return {
      at: vec4((spot.x / max(size.x, 1)) * 2 - 1, (spot.y / max(size.y, 1)) * 2 - 1, 0, 1),
      a: vec4(corner.x * HALF, corner.y * HALF, kind, spin),
      b: vec4(fade, 0, 0, 0),
    }
  },
  spot => {
    const kind = floor(spot.a.z + 0.5)
    const cs = cos(spot.a.w)
    const sn = sin(spot.a.w)
    const q = vec2(spot.a.x * cs + spot.a.y * sn, spot.a.y * cs - spot.a.x * sn)
    const bodyRow = BODY.at(kind)
    const topRow = TOP.at(kind)
    const bandRow = BAND.at(kind)
    const by = q.y - bodyRow.x
    // Narrowing the body towards its top makes a pointed petal and a three-cornered onigiri.
    const taper = max(1 - bodyRow.w * clamp(by / bodyRow.z, -1, 1), 0.2)
    const bodyD = oval(vec2(q.x / taper, by), bodyRow.y, bodyRow.z)
    const body = cover(bodyD)
    // A faint darker rim, so a white onigiri still shows on white snow.
    const rim = body - cover(bodyD + 1.4)
    const top = cover(oval(vec2(q.x, q.y - topRow.x), topRow.y, topRow.z))
    const shape = max(body, top)
    const band = cover(bar(vec2(q.x, q.y - bandRow.x), bandRow.y, bandRow.z)) * shape
    const fill = mix(mix(BODY_COLOUR.at(kind), TOP_COLOUR.at(kind), top), BAND_COLOUR.at(kind), band)
    const tint = mix(fill, vec3(fill * 0.72), rim * (1 - top))
    const a = shape * spot.b.x * 0.95
    return vec4(tint * a, a)
  },
)

export default shader({ fps: 30, passes: [ring, items] })

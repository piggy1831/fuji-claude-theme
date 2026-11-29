// A soft burst of cute Japanese things wherever you press the Fuji scene, drawn on the GPU
// over the scene. The scene itself is never redrawn, so its own slow motion carries on.
// Each press sends out one faint ring and ten small things that belong to the season shown,
// mixed differently for each press. They drift outwards, sink a little and fade, all gone within about 1.2 seconds. Nothing flashes: one ring a press,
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
// The season the theme shows, set by the theme: 0 spring, 1 summer, 2 autumn, 3 winter.
const season = values({ index: [0, 3] })

// What each of the ten slots holds, one row of slots per season (see the kinds below):
// spring: sakura petals and sakura mochi; summer: watermelon, goldfish and uchiwa fans;
// autumn: red maple leaves, ginkgo leaves, persimmons and chestnuts; winter: mikan,
// snowmen, daruma and red camellias.
const KIND = table([
  0, 1, 0, 0, 1, 0, 0, 1, 0, 0, // spring
  2, 3, 4, 2, 3, 4, 2, 3, 4, 3, // summer
  8, 5, 6, 7, 8, 5, 6, 8, 7, 5, // autumn
  9, 10, 11, 12, 9, 10, 11, 12, 12, 9, // winter
])

// Every item is drawn from the same three parts, sized per kind, so each costs the same:
// a body (oval), a top (oval, over the body) and a band (box). A part sized below zero, or
// placed far away, is left out. One row per kind, in this order.
// Body: height offset, half-width, half-height, and how much it narrows towards the top
// (below zero, towards the bottom).
const BODY = table([
  [0, 6.4, 9.5, 0.45], // sakura petal
  [1, 11, 8, 0.1], // sakura mochi
  [2, 12, 11, 0.62], // watermelon
  [0, 9, 6, 0], // goldfish
  [3, 10, 10, 0], // uchiwa fan
  [2, 11.5, 8, -0.75], // ginkgo leaf
  [-1, 11, 9.5, 0], // persimmon
  [1, 10, 10.5, 0.5], // chestnut
  [0, 7, 10, 0.45], // red maple leaf
  [-1, 10.5, 9.5, 0], // mikan
  [-4, 9, 8.5, 0], // snowman
  [0, 11, 11, 0.12], // daruma
  [0, 9.5, 9.5, 0], // camellia
])
// Top: height offset, half-width, half-height, sideways offset.
const TOP = table([
  [-3.5, 3, 4, 0], // sakura petal
  [-5, 12.5, 3.6, 0], // sakura mochi
  [1.5, 1.1, 1.7, 2.5], // watermelon
  [0, 5, 6.5, -10], // goldfish
  [3, 4.6, 4.6, 0], // uchiwa fan
  [100, 1, 1, 0], // ginkgo leaf
  [8.5, 7, 2.2, 0], // persimmon
  [-6.5, 8.5, 4, 0], // chestnut
  [100, 1, 1, 0], // red maple leaf
  [8, 4, 2, 3], // mikan
  [7, 6, 6, 0], // snowman
  [2, 6.7, 5.6, 0], // daruma
  [0, 3.4, 3.4, 0], // camellia
])
// Band: height offset, half-width, half-height, sideways offset.
const BAND = table([
  [0, -5, -5, 0], // sakura petal
  [3, -5, -5, 0], // sakura mochi
  [-7.6, 14, 2.2, 0], // watermelon
  [1.5, 1.1, 1.1, 5], // goldfish
  [-10, 1.5, 6, 0], // uchiwa fan
  [-8.5, 1, 4, 0], // ginkgo leaf
  [10.5, 1.1, 2.5, 0], // persimmon
  [0, -5, -5, 0], // chestnut
  [0, 0.6, 8, 0], // red maple leaf
  [0, -5, -5, 0], // mikan
  [1.8, 7, 1.6, 0], // snowman
  [2.6, 3.6, 0.8, 0], // daruma
  [0, -5, -5, 0], // camellia
])
const BODY_COLOUR = table([
  [0.92, 0.48, 0.63], // sakura petal
  [0.97, 0.66, 0.76], // sakura mochi
  [0.93, 0.3, 0.33], // watermelon
  [1, 0.5, 0.2], // goldfish
  [0.72, 0.86, 0.96], // uchiwa fan
  [0.98, 0.8, 0.25], // ginkgo leaf
  [0.98, 0.52, 0.18], // persimmon
  [0.5, 0.3, 0.18], // chestnut
  [0.86, 0.28, 0.16], // red maple leaf
  [1, 0.6, 0.15], // mikan
  [0.9, 0.94, 1], // snowman
  [0.85, 0.2, 0.18], // daruma
  [0.8, 0.13, 0.2], // camellia
])
const TOP_COLOUR = table([
  [0.99, 0.78, 0.85], // sakura petal
  [0.42, 0.62, 0.36], // sakura mochi
  [0.18, 0.12, 0.12], // watermelon
  [0.95, 0.33, 0.2], // goldfish
  [0.9, 0.3, 0.32], // uchiwa fan
  [1, 1, 1], // ginkgo leaf
  [0.35, 0.5, 0.25], // persimmon
  [0.88, 0.78, 0.6], // chestnut
  [1, 1, 1], // red maple leaf
  [0.35, 0.55, 0.28], // mikan
  [0.9, 0.94, 1], // snowman
  [1, 0.95, 0.88], // daruma
  [1, 0.82, 0.3], // camellia
])
const BAND_COLOUR = table([
  [0, 0, 0], // sakura petal
  [0, 0, 0], // sakura mochi
  [0.3, 0.6, 0.3], // watermelon
  [0.12, 0.1, 0.1], // goldfish
  [0.55, 0.4, 0.25], // uchiwa fan
  [0.6, 0.55, 0.25], // ginkgo leaf
  [0.4, 0.28, 0.18], // persimmon
  [0, 0, 0], // chestnut
  [0.66, 0.18, 0.1], // red maple leaf
  [0, 0, 0], // mikan
  [0.85, 0.25, 0.25], // snowman
  [0.15, 0.12, 0.12], // daruma
  [0, 0, 0], // camellia
])
// Whether the kind tumbles as it flies (leaves and petals; the rest only rock), and whether
// its band is kept inside the body and top (a fan's handle and a leaf's stem stick out).
const HOW = table([
  [1, 1], // sakura petal
  [0, 1], // sakura mochi
  [0, 1], // watermelon
  [0, 1], // goldfish
  [0, 0], // uchiwa fan
  [1, 0], // ginkgo leaf
  [0, 0], // persimmon
  [0, 1], // chestnut
  [1, 1], // red maple leaf
  [0, 1], // mikan
  [0, 1], // snowman
  [0, 1], // daruma
  [0, 1], // camellia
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
    const row = clamp(floor(season.index + 0.5), 0, 3)
    const kind = KIND.at(row * ITEMS + mod(i + shift, ITEMS))
    const out = 1 - (1 - t / LIFE) * (1 - t / LIFE)
    const dist = path.z * out
    // Items drift outwards, then sink as they slow.
    const centre = vec2(ptr.at.x + path.x * dist, ptr.at.y + path.y * dist - 22 * t * t)
    // Petals and leaves tumble; the rest only rock a little, so they stay easy to recognise.
    const spin = HOW.at(kind).x > 0.5 ? spinRow.x + t * spinRow.y : 0.35 * sin(spinRow.x + t * spinRow.y * 1.5)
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
    const top = cover(oval(vec2(q.x - topRow.w, q.y - topRow.x), topRow.y, topRow.z))
    const shape = max(body, top)
    const bandAlone = cover(bar(vec2(q.x - bandRow.w, q.y - bandRow.x), bandRow.y, bandRow.z))
    const band = HOW.at(kind).y > 0.5 ? bandAlone * shape : bandAlone
    const fill = mix(mix(BODY_COLOUR.at(kind), TOP_COLOUR.at(kind), top), BAND_COLOUR.at(kind), band)
    const tint = mix(fill, vec3(fill * 0.72), rim * (1 - top))
    const a = max(shape, band) * spot.b.x * 0.95
    return vec4(tint * a, a)
  },
)

export default shader({ fps: 30, passes: [ring, items] })

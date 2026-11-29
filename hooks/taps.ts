// A soft burst of cute Japanese things wherever you press the Fuji scene, drawn on the GPU
// over the scene. The scene itself is never redrawn, so its own slow motion carries on.
// Each press sends out one faint ring and ten small things that belong to the season shown,
// with a nigiri, a torii gate or a kimono now and then, mixed differently for each press.
// They drift outwards, sink a little and fade, all gone within about 1.2 seconds. Nothing
// flashes: one ring a press, and each thing crosses a spot once.

import {
  abs, clamp, cos, PI, floor, fract, length, max, min, mix, mod, picture, pointer, pointerCount, pointers, shader, shapes,
  sin, size, smoothstep, step, table, values, vec2, vec3, vec4,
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

// Slots in each season's ring of things. A press takes ten in a row from a starting place
// picked from where it landed, so each burst holds a different handful.
const RING = 20

// What each slot holds, one row of twenty per season (see the kinds below):
// spring: sakura petals and sakura mochi; summer: watermelon, goldfish and uchiwa fans;
// autumn: red maple leaves, ginkgo leaves, persimmons and chestnuts; winter: mikan,
// snowmen, daruma and red camellias. In every season a nigiri, a torii gate and a kimono
// dyed in the season's colours turn up now and then.
const KIND = table([
  0, 1, 0, 13, 0, 0, 1, 0, 15, 0, 0, 1, 0, 0, 14, 0, 1, 0, 0, 1, // spring
  2, 3, 4, 2, 13, 3, 4, 2, 3, 16, 4, 2, 3, 14, 4, 2, 3, 4, 2, 3, // summer
  8, 5, 6, 7, 8, 13, 5, 6, 8, 7, 17, 5, 8, 6, 7, 14, 8, 5, 6, 8, // autumn
  9, 10, 11, 12, 9, 13, 10, 11, 12, 9, 18, 10, 12, 11, 9, 14, 10, 12, 9, 11, // winter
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
  [-3, 12.5, 6, 0], // nigiri
  [9, 14.5, 1.5, 0], // torii gate
  [-3, 7.5, 11, 0.3], // spring kimono
  [-3, 7.5, 11, 0.3], // summer kimono
  [-3, 7.5, 11, 0.3], // autumn kimono
  [-3, 7.5, 11, 0.3], // winter kimono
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
  [3.5, 13.5, 4.5, 0], // nigiri
  [4.2, 11, 1, 0], // torii gate
  [1, 12, 6.5, 0], // spring kimono
  [1, 12, 6.5, 0], // summer kimono
  [1, 12, 6.5, 0], // autumn kimono
  [1, 12, 6.5, 0], // winter kimono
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
  [0, 2.4, 8.5, 0], // nigiri
  [-3, 1.6, 8.5, 7.5], // torii gate
  [-2.5, 6, 2, 0], // spring kimono
  [-2.5, 6, 2, 0], // summer kimono
  [-2.5, 6, 2, 0], // autumn kimono
  [-2.5, 6, 2, 0], // winter kimono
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
  [1, 0.98, 0.93], // nigiri
  [0.84, 0.27, 0.2], // torii gate
  [0.95, 0.62, 0.72], // spring kimono
  [0.45, 0.62, 0.86], // summer kimono
  [0.82, 0.35, 0.2], // autumn kimono
  [0.68, 0.16, 0.24], // winter kimono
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
  [1, 0.55, 0.38], // nigiri
  [0.84, 0.27, 0.2], // torii gate
  [0.93, 0.58, 0.69], // spring kimono
  [0.42, 0.58, 0.84], // summer kimono
  [0.8, 0.32, 0.18], // autumn kimono
  [0.66, 0.15, 0.23], // winter kimono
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
  [0.17, 0.22, 0.17], // nigiri
  [0.84, 0.27, 0.2], // torii gate
  [0.98, 0.86, 0.5], // spring kimono
  [0.95, 0.95, 0.98], // summer kimono
  [0.97, 0.8, 0.35], // autumn kimono
  [0.95, 0.92, 0.88], // winter kimono
])
// Whether the kind tumbles as it flies (leaves and petals; the rest only rock), whether its
// band is kept inside the body and top (a fan's handle and a leaf's stem stick out),
// whether the band is mirrored to both sides (a torii's two pillars), and whether its body
// and top are straight-edged boxes instead of ovals (1: a torii's beams; 2: a kimono's robe
// and sleeves, which also get a white V collar).
const HOW = table([
  [1, 1, 0, 0], // sakura petal
  [0, 1, 0, 0], // sakura mochi
  [0, 1, 0, 0], // watermelon
  [0, 1, 0, 0], // goldfish
  [0, 0, 0, 0], // uchiwa fan
  [1, 0, 0, 0], // ginkgo leaf
  [0, 0, 0, 0], // persimmon
  [0, 1, 0, 0], // chestnut
  [1, 1, 0, 0], // red maple leaf
  [0, 1, 0, 0], // mikan
  [0, 1, 0, 0], // snowman
  [0, 1, 0, 0], // daruma
  [0, 1, 0, 0], // camellia
  [0, 1, 0, 0], // nigiri
  [0, 0, 1, 1], // torii gate
  [0, 1, 0, 2], // spring kimono
  [0, 1, 0, 2], // summer kimono
  [0, 1, 0, 2], // autumn kimono
  [0, 1, 0, 2], // winter kimono
])

// Every colour leans a little towards the theme's soft blue-white, so all the things in a
// burst sit together as one family against the calm scene.
const HARMONY = vec3(0.86, 0.9, 0.96)

// How far a point is outside an oval of half-width `w` and half-height `h`, roughly in points.
const oval = (q: vec2, w: number, h: number) => (length(vec2(q.x / w, q.y / h)) - 1) * min(w, h)

// How far a point is outside a box with softly rounded corners (negative inside), so
// nothing looks cut from card.
const soft = (q: vec2, w: number, h: number) => {
  const r = min(1.8, min(w, h) * 0.6)
  const d = vec2(abs(q) - vec2(w - r, h - r))
  return length(vec2(max(d.x, 0), max(d.y, 0))) + min(max(d.x, d.y), 0) - r
}

// Soft coverage from a distance, a little over a point of softening.
const cover = (d: number) => clamp(0.5 - d * 0.5, 0, 1)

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
    const shift = floor(fract(sin(ptr.at.x * 0.0731 + ptr.at.y * 0.1173) * 437.5) * RING)
    const row = clamp(floor(season.index + 0.5), 0, 3)
    const kind = KIND.at(row * RING + mod(i + shift, RING))
    const out = 1 - (1 - t / LIFE) * (1 - t / LIFE)
    const dist = path.z * out
    // Items drift outwards, then sink as they slow.
    const tumbles = HOW.at(kind).x
    // Petals and leaves sway from side to side as they sink, like real ones on the air.
    const sway = tumbles * 5 * sin(t * 6 + i * 1.7) * out
    const centre = vec2(ptr.at.x + path.x * dist + sway, ptr.at.y + path.y * dist - 22 * t * t)
    // Petals and leaves tumble; the rest only rock a little, so they stay easy to recognise.
    const spin = tumbles > 0.5 ? spinRow.x + t * spinRow.y : 0.35 * sin(spinRow.x + t * spinRow.y * 1.5)
    // Each thing pops out small and grows with a little bounce, settling by a quarter second.
    const grow = clamp(t / 0.28, 0, 1)
    const pop = 0.35 + 0.65 * grow + 0.12 * sin(grow * PI)
    // Petals and leaves also turn over in the air, showing their thin side and their back.
    const flip = tumbles > 0.5 ? cos(t * (4 + spinRow.z * 3) + i) : 1
    const corner = CORNER.at(vertex)
    const reach = HALF * path.w
    const spot = vec2(centre + corner * reach)
    const fade = 1 - smoothstep(0.55, LIFE, t)
    return {
      at: vec4((spot.x / max(size.x, 1)) * 2 - 1, (spot.y / max(size.y, 1)) * 2 - 1, 0, 1),
      a: vec4(corner.x * HALF, corner.y * HALF, kind, spin),
      b: vec4(fade, pop, flip, 0),
    }
  },
  spot => {
    const kind = floor(spot.a.z + 0.5)
    const cs = cos(spot.a.w)
    const sn = sin(spot.a.w)
    const turned = vec2(vec2(spot.a.x * cs + spot.a.y * sn, spot.a.y * cs - spot.a.x * sn) / max(spot.b.y, 0.2))
    const flip = spot.b.z
    const q = vec2(turned.x / max(abs(flip), 0.12), turned.y)
    const bodyRow = BODY.at(kind)
    const topRow = TOP.at(kind)
    const bandRow = BAND.at(kind)
    const how = HOW.at(kind)
    const by = q.y - bodyRow.x
    // Narrowing the body towards its top makes a pointed petal and a three-cornered onigiri.
    const taper = max(1 - bodyRow.w * clamp(by / bodyRow.z, -1, 1), 0.2)
    const boxy = how.w > 0.5
    const bodyD = boxy ? soft(vec2(q.x / taper, by), bodyRow.y, bodyRow.z) : oval(vec2(q.x / taper, by), bodyRow.y, bodyRow.z)
    const body = cover(bodyD)
    // A faint darker rim, so a white onigiri still shows on white snow.
    const rim = body - cover(bodyD + 1.6)
    const topQ = vec2(q.x - topRow.w, q.y - topRow.x)
    const top = cover(boxy ? soft(topQ, topRow.y, topRow.z) : oval(topQ, topRow.y, topRow.z))
    const shape = max(body, top)
    const bandX = how.z > 0.5 ? abs(q.x) - bandRow.w : q.x - bandRow.w
    const bandAlone = cover(soft(vec2(bandX, q.y - bandRow.x), bandRow.y, bandRow.z))
    const band = how.y > 0.5 ? bandAlone * shape : bandAlone
    const fill = mix(mix(BODY_COLOUR.at(kind), TOP_COLOUR.at(kind), top), BAND_COLOUR.at(kind), band)
    // A kimono's white collar: a V from the shoulders down to the obi.
    const vee = abs(abs(q.x) - (q.y + 0.5) * 0.42) - 0.9
    const collar = how.w > 1.5 ? cover(vee) * step(-0.5, q.y) * step(q.y, 7.5) * shape * (1 - band) : 0
    const dressed = mix(mix(fill, vec3(fill * 0.84), rim * (1 - top)), vec3(0.97, 0.96, 0.94), collar)
    // Soft light from the upper left: brighter at the top, a touch darker below, with a
    // gentle sheen, so each thing looks rounded rather than flat. The back of a turning
    // petal or leaf is a little darker.
    const light = 1.06 + 0.14 * clamp((q.y - q.x * 0.5) / 12, -1, 1)
    const sheen = (1 - smoothstep(0, 7, length(vec2(q.x + 4, q.y - 5)))) * 0.28 * (1 - band) * (1 - collar)
    const back = flip < 0 ? 0.86 : 1
    const lit = mix(vec3(dressed * light * back), vec3(1, 1, 1), sheen)
    const tint = mix(lit, HARMONY, 0.12)
    const a = max(shape, band) * spot.b.x * 0.95
    return vec4(tint * a, a)
  },
)

export default shader({ fps: 30, passes: [ring, items] })

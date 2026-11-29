// A burst of little Japanese things wherever you press the Fuji scene, drawn on the GPU over
// the scene. The scene itself is never redrawn, so its own slow motion carries on.
//
// The things are drawn once, in detail, into a sheet of stickers (an atlas) when the theme
// starts: each from up to 12 simple parts (ovals, rounded boxes, lines, rings and
// triangles), the way the hand-drawn burst icons were. Each press then places five
// stickers, chosen from the season shown, which pop out with a small bounce, drift
// outwards, sink and fade, all gone within about 1.2 seconds. Petals and leaves sway and
// turn over as they fall. Nothing flashes: one faint ring a press, and each thing crosses
// a spot once.

import {
  abs, clamp, cos, dot, floor, fract, length, max, min, mix, mod, PI, picture, pointer, pointerCount, pointers,
  shader, shapes, sign, signed, sin, size, smoothstep, sqrt, buffer, table, values, vec2, vec3, vec4,
} from 'claude-code/shader'

// Things in one burst: a few, so it stays light and calm.
const ITEMS = 5
const LIFE = 1.2
// Pointers the burst follows at once.
const PRESSES = 4
// Half the width of the square each thing is drawn in, in sticker units (about a point).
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

// Each item's direction (cos, sin), how far it travels and its size.
const PATH = table([
  [1, 0, 79, 1],
  [0.6333, 0.7739, 70, 0.88],
  [0.0484, 0.9988, 94.3, 0.86],
  [-0.3264, 0.9452, 62.1, 0.97],
  [-0.641, 0.7676, 92.4, 1.11],
  [-0.9628, 0.2703, 73.2, 1.15],
  [-0.83, -0.5578, 75.5, 1.06],
  [-0.0782, -0.9969, 90.8, 0.92],
  [0.5604, -0.8282, 62.5, 0.85],
  [0.84, -0.5427, 95.2, 0.92],
])
// Each item's starting turn, how fast it spins and a shade from 0 to 1.
const SPIN = table([
  [0, -2, 0.5],
  [0.885, 2.9463, 0.873],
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

// Slots in each season's ring of things. A press takes five in a row from a starting place
// picked from where it landed, so each burst holds a different handful.
const RING = 20

// The stickers, by number:
//   0 sakura petal
//   1 sakura flower
//   2 sakura mochi
//   3 watermelon
//   4 goldfish
//   5 uchiwa fan
//   6 ginkgo leaf
//   7 persimmon
//   8 chestnut
//   9 red maple leaf
//   10 mikan
//   11 snowman
//   12 daruma
//   13 camellia
//   14 nigiri
//   15 torii gate
//   16 spring kimono
//   17 summer kimono
//   18 autumn kimono
//   19 winter kimono
const ICONS = 20
// Parts a sticker may have.
const SLOTS = 12

// What each slot holds, one row of twenty per season: spring is sakura petals, sakura
// flowers and sakura mochi; summer watermelon, goldfish and uchiwa fans; autumn red maple
// and ginkgo leaves, persimmons and chestnuts; winter mikan, snowmen, daruma and
// camellias. In every season a nigiri, a torii gate and a kimono dyed in the season's
// colours turn up now and then.
const KIND = table([
  0, 1, 2, 0, 14, 1, 0, 2, 16, 0, 1, 0, 2, 0, 15, 1, 0, 2, 0, 1, // spring
  3, 4, 5, 3, 14, 4, 5, 3, 4, 17, 5, 3, 4, 15, 5, 3, 4, 5, 3, 4, // summer
  9, 6, 7, 8, 9, 14, 6, 7, 9, 8, 18, 6, 9, 7, 8, 15, 9, 6, 7, 9, // autumn
  10, 11, 12, 13, 10, 14, 11, 12, 13, 10, 19, 11, 13, 12, 10, 15, 11, 13, 10, 12, // winter
])
// 1 for the things that tumble and turn over as they fall: petals, flowers and leaves.
const TUMBLE = table([1, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0])

// Where each sticker's parts start in the lists below, and how many it has.
const START = table([0, 5, 17, 25, 34, 43, 52, 60, 66, 71, 83, 91, 102, 114, 126, 133, 141, 153, 165, 177], 'int')
const COUNT = table([5, 12, 8, 9, 9, 9, 8, 6, 5, 12, 8, 11, 12, 12, 7, 8, 12, 12, 12, 12], 'int')

// Each part, as small whole numbers. First: its kind times two, plus one if it cuts out
// (kinds: 0 oval, 1 rounded box, 2 line, 3 ring, 4 triangle with its apex first); its
// centre, or a line's start, or a triangle's apex, in half-units; and its turn, in steps
// of 5 degrees.
const PART = table([
  [0, 0, -2, 0], // sakura petal
  [1, 0, 24, 0], // sakura petal
  [0, 0, -7, 0], // sakura petal
  [4, 0, -22, 0], // sakura petal
  [6, 0, -2, 0], // sakura petal
  [0, 0, 13, 0], // sakura flower
  [0, 12, 4, -14], // sakura flower
  [0, 8, -11, -29], // sakura flower
  [0, -8, -11, -43], // sakura flower
  [0, -12, 4, -58], // sakura flower
  [1, 0, 25, 0], // sakura flower
  [1, 24, 8, -14], // sakura flower
  [1, 15, -20, -29], // sakura flower
  [1, -15, -20, -43], // sakura flower
  [1, -24, 8, -58], // sakura flower
  [0, 0, 0, 0], // sakura flower
  [0, 0, 0, 0], // sakura flower
  [0, 0, 2, 0], // sakura mochi
  [0, -9, 10, 0], // sakura mochi
  [0, 0, -13, 0], // sakura mochi
  [4, -22, -13, 0], // sakura mochi
  [4, -12, -13, 0], // sakura mochi
  [4, 12, -13, 0], // sakura mochi
  [0, 7, 12, 0], // sakura mochi
  [0, 7, 12, 0], // sakura mochi
  [8, 0, 22, 0], // watermelon
  [8, 0, 20, 0], // watermelon
  [8, 0, 18, 0], // watermelon
  [0, -8, 0, 0], // watermelon
  [0, 8, 0, 0], // watermelon
  [0, 0, 9, 0], // watermelon
  [0, -13, -9, 0], // watermelon
  [0, 13, -9, 0], // watermelon
  [0, 0, -6, 0], // watermelon
  [0, -18, 6, 7], // goldfish
  [0, -18, -6, -7], // goldfish
  [0, 4, 0, 0], // goldfish
  [0, 2, 12, 3], // goldfish
  [0, 3, -5, 0], // goldfish
  [0, 2, -11, -4], // goldfish
  [0, 14, 3, 0], // goldfish
  [0, 14, 3, 0], // goldfish
  [4, 21, -3, 0], // goldfish
  [2, 0, -18, 0], // uchiwa fan
  [0, 0, 8, 0], // uchiwa fan
  [6, 0, 8, 0], // uchiwa fan
  [4, 0, -10, 0], // uchiwa fan
  [4, 0, -10, 0], // uchiwa fan
  [4, 0, -10, 0], // uchiwa fan
  [4, 0, -10, 0], // uchiwa fan
  [0, 0, 9, 0], // uchiwa fan
  [0, -3, 12, 0], // uchiwa fan
  [4, 0, -14, 0], // ginkgo leaf
  [8, 0, -16, -36], // ginkgo leaf
  [0, 0, 13, 0], // ginkgo leaf
  [1, 0, 20, 0], // ginkgo leaf
  [4, 0, -14, 0], // ginkgo leaf
  [4, 0, -14, 0], // ginkgo leaf
  [4, 0, -14, 0], // ginkgo leaf
  [4, 0, -14, 0], // ginkgo leaf
  [0, 0, -3, 0], // persimmon
  [0, -10, 5, 4], // persimmon
  [0, -7, 16, 5], // persimmon
  [0, 7, 16, -5], // persimmon
  [0, 0, 18, 0], // persimmon
  [2, 0, 23, 0], // persimmon
  [8, 0, 20, 0], // chestnut
  [0, 0, -12, 0], // chestnut
  [6, 0, -12, 0], // chestnut
  [0, -7, 4, -4], // chestnut
  [0, 0, 21, 0], // chestnut
  [0, 0, -2, 0], // red maple leaf
  [8, 0, 24, 0], // red maple leaf
  [8, 19, 15, -10], // red maple leaf
  [8, -19, 15, 10], // red maple leaf
  [8, 19, -6, -22], // red maple leaf
  [8, -19, -6, 22], // red maple leaf
  [4, 0, -2, 0], // red maple leaf
  [4, 0, -2, 0], // red maple leaf
  [4, 0, -2, 0], // red maple leaf
  [4, 0, -2, 0], // red maple leaf
  [4, 0, -2, 0], // red maple leaf
  [4, 0, -4, 0], // red maple leaf
  [0, 0, -3, 0], // mikan
  [0, -9, 5, 4], // mikan
  [0, 8, 19, -6], // mikan
  [4, 6, 18, 0], // mikan
  [2, 0, 18, 0], // mikan
  [0, 6, -6, 0], // mikan
  [0, -4, -10, 0], // mikan
  [0, 10, 2, 0], // mikan
  [0, 0, -10, 0], // snowman
  [6, 0, -10, 0], // snowman
  [0, 0, 14, 0], // snowman
  [6, 0, 14, 0], // snowman
  [2, 0, 3, 0], // snowman
  [2, 7, -4, -2], // snowman
  [0, -5, 16, 0], // snowman
  [0, 5, 16, 0], // snowman
  [0, 1, 12, 0], // snowman
  [0, 0, -8, 0], // snowman
  [0, 0, -15, 0], // snowman
  [0, 0, 0, 0], // daruma
  [0, 0, 6, 0], // daruma
  [4, -14, 17, 0], // daruma
  [4, 14, 17, 0], // daruma
  [6, -6, 8, 0], // daruma
  [6, 6, 8, 0], // daruma
  [0, -6, 8, 0], // daruma
  [0, 6, 8, 0], // daruma
  [4, -10, -2, 0], // daruma
  [4, 10, -2, 0], // daruma
  [4, -12, -16, 0], // daruma
  [4, 12, -16, 0], // daruma
  [0, 7, 9, -7], // camellia
  [0, 11, -3, -22], // camellia
  [0, 0, -11, -36], // camellia
  [0, -11, -3, -50], // camellia
  [0, -7, 9, -65], // camellia
  [4, 0, 0, 0], // camellia
  [4, 0, 0, 0], // camellia
  [4, 0, 0, 0], // camellia
  [4, 0, 0, 0], // camellia
  [4, 0, 0, 0], // camellia
  [0, 0, 0, 0], // camellia
  [0, 1, 3, 0], // camellia
  [2, 0, -7, 0], // nigiri
  [6, 0, -7, 0], // nigiri
  [0, 0, 5, 0], // nigiri
  [4, -18, 7, 0], // nigiri
  [4, -2, 7, 0], // nigiri
  [4, 14, 7, 0], // nigiri
  [2, 0, -1, 0], // nigiri
  [2, -16, -6, 0], // torii gate
  [2, 16, -6, 0], // torii gate
  [2, 0, 11, 0], // torii gate
  [2, 0, 24, 0], // torii gate
  [2, 0, 28, 0], // torii gate
  [2, 0, 18, 0], // torii gate
  [2, -16, -30, 0], // torii gate
  [2, 16, -30, 0], // torii gate
  [2, 0, -9, 0], // spring kimono
  [2, -22, 15, 6], // spring kimono
  [2, 22, 15, -6], // spring kimono
  [2, 0, 19, 0], // spring kimono
  [4, -16, 4, 0], // spring kimono
  [4, 16, 4, 0], // spring kimono
  [4, -11, 28, 0], // spring kimono
  [4, 11, 28, 0], // spring kimono
  [2, 0, -3, 0], // spring kimono
  [0, -8, -17, 0], // spring kimono
  [0, 7, -21, 0], // spring kimono
  [0, 23, 16, 0], // spring kimono
  [2, 0, -9, 0], // summer kimono
  [2, -22, 15, 6], // summer kimono
  [2, 22, 15, -6], // summer kimono
  [2, 0, 19, 0], // summer kimono
  [4, -16, 4, 0], // summer kimono
  [4, 16, 4, 0], // summer kimono
  [4, -11, 28, 0], // summer kimono
  [4, 11, 28, 0], // summer kimono
  [2, 0, -3, 0], // summer kimono
  [0, -8, -17, 0], // summer kimono
  [0, 7, -21, 0], // summer kimono
  [0, 23, 16, 0], // summer kimono
  [2, 0, -9, 0], // autumn kimono
  [2, -22, 15, 6], // autumn kimono
  [2, 22, 15, -6], // autumn kimono
  [2, 0, 19, 0], // autumn kimono
  [4, -16, 4, 0], // autumn kimono
  [4, 16, 4, 0], // autumn kimono
  [4, -11, 28, 0], // autumn kimono
  [4, 11, 28, 0], // autumn kimono
  [2, 0, -3, 0], // autumn kimono
  [0, -8, -17, 0], // autumn kimono
  [0, 7, -21, 0], // autumn kimono
  [0, 23, 16, 0], // autumn kimono
  [2, 0, -9, 0], // winter kimono
  [2, -22, 15, 6], // winter kimono
  [2, 22, 15, -6], // winter kimono
  [2, 0, 19, 0], // winter kimono
  [4, -16, 4, 0], // winter kimono
  [4, 16, 4, 0], // winter kimono
  [4, -11, 28, 0], // winter kimono
  [4, 11, 28, 0], // winter kimono
  [2, 0, -3, 0], // winter kimono
  [0, -8, -17, 0], // winter kimono
  [0, 7, -21, 0], // winter kimono
  [0, 23, 16, 0], // winter kimono
], 'int')
// Then its size in half-units (an oval's or ring's half-width and half-height, a box's
// half-width and half-height, a line's end, a triangle's half-base and height), a box's
// corner, a line's or ring's half-thickness or a triangle's rounding in quarter-units, and
// its colour on the palette.
const SIZE = table([
  [14, 23, 0, 0], // sakura petal
  [6, 8, 0, 0], // sakura petal
  [6, 11, 0, 1], // sakura petal
  [0, 8, 2, 2], // sakura petal
  [14, 23, 1, 3], // sakura petal
  [10, 13, 0, 0], // sakura flower
  [10, 13, 0, 0], // sakura flower
  [10, 13, 0, 0], // sakura flower
  [10, 13, 0, 0], // sakura flower
  [10, 13, 0, 0], // sakura flower
  [3, 5, 0, 0], // sakura flower
  [3, 5, 0, 0], // sakura flower
  [3, 5, 0, 0], // sakura flower
  [3, 5, 0, 0], // sakura flower
  [3, 5, 0, 0], // sakura flower
  [7, 7, 0, 4], // sakura flower
  [3, 3, 0, 5], // sakura flower
  [24, 18, 0, 6], // sakura mochi
  [7, 4, 0, 7], // sakura mochi
  [28, 9, 0, 8], // sakura mochi
  [22, -13, 2, 9], // sakura mochi
  [-18, -7, 1, 9], // sakura mochi
  [18, -7, 1, 9], // sakura mochi
  [4, 4, 0, 4], // sakura mochi
  [2, 2, 0, 5], // sakura mochi
  [27, 40, 10, 10], // watermelon
  [24, 35, 8, 11], // watermelon
  [22, 31, 6, 12], // watermelon
  [2, 3, 0, 13], // watermelon
  [2, 3, 0, 13], // watermelon
  [2, 3, 0, 13], // watermelon
  [2, 3, 0, 13], // watermelon
  [2, 3, 0, 13], // watermelon
  [2, 3, 0, 13], // watermelon
  [10, 5, 0, 14], // goldfish
  [10, 5, 0, 14], // goldfish
  [18, 13, 0, 15], // goldfish
  [7, 4, 0, 14], // goldfish
  [11, 4, 0, 16], // goldfish
  [5, 2, 0, 14], // goldfish
  [4, 4, 0, 17], // goldfish
  [2, 2, 0, 18], // goldfish
  [22, -4, 1, 19], // goldfish
  [3, 12, 3, 20], // uchiwa fan
  [23, 21, 0, 21], // uchiwa fan
  [23, 21, 3, 22], // uchiwa fan
  [-16, 20, 1, 23], // uchiwa fan
  [-6, 27, 1, 23], // uchiwa fan
  [6, 27, 1, 23], // uchiwa fan
  [16, 20, 1, 23], // uchiwa fan
  [9, 9, 0, 24], // uchiwa fan
  [3, 2, 0, 25], // uchiwa fan
  [4, -28, 3, 26], // ginkgo leaf
  [25, 32, 10, 27], // ginkgo leaf
  [26, 9, 0, 27], // ginkgo leaf
  [5, 8, 0, 27], // ginkgo leaf
  [-15, 13, 1, 28], // ginkgo leaf
  [-6, 15, 1, 28], // ginkgo leaf
  [6, 15, 1, 28], // ginkgo leaf
  [15, 13, 1, 28], // ginkgo leaf
  [23, 20, 0, 29], // persimmon
  [5, 3, 0, 30], // persimmon
  [7, 3, 0, 31], // persimmon
  [7, 3, 0, 31], // persimmon
  [3, 6, 0, 9], // persimmon
  [2, 4, 2, 32], // persimmon
  [19, 34, 16, 33], // chestnut
  [18, 8, 0, 34], // chestnut
  [18, 8, 1, 35], // chestnut
  [3, 6, 0, 36], // chestnut
  [2, 3, 0, 37], // chestnut
  [9, 9, 0, 38], // red maple leaf
  [9, 26, 3, 38], // red maple leaf
  [9, 26, 3, 38], // red maple leaf
  [9, 26, 3, 38], // red maple leaf
  [9, 22, 3, 38], // red maple leaf
  [9, 22, 3, 38], // red maple leaf
  [0, 18, 1, 39], // red maple leaf
  [14, 11, 1, 39], // red maple leaf
  [-14, 11, 1, 39], // red maple leaf
  [14, -5, 1, 39], // red maple leaf
  [-14, -5, 1, 39], // red maple leaf
  [1, -26, 3, 39], // red maple leaf
  [23, 20, 0, 40], // mikan
  [5, 3, 0, 41], // mikan
  [8, 4, 0, 42], // mikan
  [13, 22, 1, 43], // mikan
  [2, 3, 2, 32], // mikan
  [1, 1, 0, 44], // mikan
  [1, 1, 0, 44], // mikan
  [1, 1, 0, 44], // mikan
  [19, 17, 0, 17], // snowman
  [19, 17, 2, 45], // snowman
  [13, 12, 0, 17], // snowman
  [13, 12, 2, 45], // snowman
  [14, 3, 4, 46], // snowman
  [3, 6, 3, 46], // snowman
  [2, 2, 0, 13], // snowman
  [2, 2, 0, 13], // snowman
  [4, 2, 0, 47], // snowman
  [2, 2, 0, 13], // snowman
  [2, 2, 0, 13], // snowman
  [27, 27, 0, 48], // daruma
  [17, 14, 0, 49], // daruma
  [-3, 14, 4, 50], // daruma
  [3, 14, 4, 50], // daruma
  [4, 4, 1, 50], // daruma
  [4, 4, 1, 50], // daruma
  [2, 2, 0, 50], // daruma
  [2, 2, 0, 50], // daruma
  [-1, 1, 3, 50], // daruma
  [1, 1, 3, 50], // daruma
  [-3, -21, 4, 51], // daruma
  [3, -21, 4, 51], // daruma
  [11, 13, 0, 52], // camellia
  [11, 13, 0, 52], // camellia
  [11, 13, 0, 52], // camellia
  [11, 13, 0, 52], // camellia
  [11, 13, 0, 52], // camellia
  [9, 13, 1, 53], // camellia
  [15, -5, 1, 53], // camellia
  [0, -16, 1, 53], // camellia
  [-15, -5, 1, 53], // camellia
  [-9, 13, 1, 53], // camellia
  [7, 7, 0, 54], // camellia
  [1, 1, 0, 55], // camellia
  [30, 13, 24, 56], // nigiri
  [29, 13, 2, 57], // nigiri
  [32, 10, 0, 58], // nigiri
  [-10, 13, 3, 59], // nigiri
  [6, 13, 3, 59], // nigiri
  [20, 11, 3, 59], // nigiri
  [6, 19, 4, 60], // nigiri
  [4, 25, 2, 61], // torii gate
  [4, 25, 2, 61], // torii gate
  [25, 3, 2, 61], // torii gate
  [32, 4, 5, 61], // torii gate
  [34, 2, 3, 13], // torii gate
  [3, 4, 2, 61], // torii gate
  [5, 2, 2, 13], // torii gate
  [5, 2, 2, 13], // torii gate
  [16, 19, 5, 62], // spring kimono
  [11, 7, 6, 62], // spring kimono
  [11, 7, 6, 62], // spring kimono
  [14, 9, 5, 62], // spring kimono
  [-16, -27, 2, 63], // spring kimono
  [16, -27, 2, 63], // spring kimono
  [0, 9, 4, 17], // spring kimono
  [0, 9, 4, 17], // spring kimono
  [16, 5, 2, 51], // spring kimono
  [3, 3, 0, 64], // spring kimono
  [3, 3, 0, 64], // spring kimono
  [2, 2, 0, 64], // spring kimono
  [16, 19, 5, 65], // summer kimono
  [11, 7, 6, 65], // summer kimono
  [11, 7, 6, 65], // summer kimono
  [14, 9, 5, 65], // summer kimono
  [-16, -27, 2, 66], // summer kimono
  [16, -27, 2, 66], // summer kimono
  [0, 9, 4, 17], // summer kimono
  [0, 9, 4, 17], // summer kimono
  [16, 5, 2, 17], // summer kimono
  [3, 3, 0, 67], // summer kimono
  [3, 3, 0, 67], // summer kimono
  [2, 2, 0, 67], // summer kimono
  [16, 19, 5, 68], // autumn kimono
  [11, 7, 6, 68], // autumn kimono
  [11, 7, 6, 68], // autumn kimono
  [14, 9, 5, 68], // autumn kimono
  [-16, -27, 2, 69], // autumn kimono
  [16, -27, 2, 69], // autumn kimono
  [0, 9, 4, 17], // autumn kimono
  [0, 9, 4, 17], // autumn kimono
  [16, 5, 2, 51], // autumn kimono
  [3, 3, 0, 70], // autumn kimono
  [3, 3, 0, 70], // autumn kimono
  [2, 2, 0, 70], // autumn kimono
  [16, 19, 5, 71], // winter kimono
  [11, 7, 6, 71], // winter kimono
  [11, 7, 6, 71], // winter kimono
  [14, 9, 5, 71], // winter kimono
  [-16, -27, 2, 72], // winter kimono
  [16, -27, 2, 72], // winter kimono
  [0, 9, 4, 17], // winter kimono
  [0, 9, 4, 17], // winter kimono
  [16, 5, 2, 73], // winter kimono
  [3, 3, 0, 74], // winter kimono
  [3, 3, 0, 74], // winter kimono
  [2, 2, 0, 74], // winter kimono
], 'int')
// The colours the stickers are painted in, 0 to 255.
const PALETTE = table([
  [247, 184, 203], // #f7b8cb
  [251, 214, 225], // #fbd6e1
  [228, 138, 165], // #e48aa5
  [239, 160, 185], // #efa0b9
  [224, 112, 143], // #e0708f
  [251, 230, 162], // #fbe6a2
  [246, 182, 200], // #f6b6c8
  [253, 227, 234], // #fde3ea
  [122, 165, 90], // #7aa55a
  [93, 138, 69], // #5d8a45
  [90, 166, 90], // #5aa65a
  [246, 240, 224], // #f6f0e0
  [239, 91, 95], // #ef5b5f
  [43, 43, 43], // #2b2b2b
  [255, 106, 61], // #ff6a3d
  [255, 138, 61], // #ff8a3d
  [255, 178, 122], // #ffb27a
  [255, 255, 255], // #ffffff
  [34, 34, 34], // #222222
  [196, 82, 42], // #c4522a
  [138, 90, 59], // #8a5a3b
  [207, 230, 247], // #cfe6f7
  [127, 169, 207], // #7fa9cf
  [169, 199, 224], // #a9c7e0
  [228, 90, 90], // #e45a5a
  [243, 154, 154], // #f39a9a
  [181, 138, 42], // #b58a2a
  [246, 201, 69], // #f6c945
  [224, 169, 44], // #e0a92c
  [246, 139, 44], // #f68b2c
  [255, 197, 138], // #ffc58a
  [79, 122, 58], // #4f7a3a
  [107, 74, 43], // #6b4a2b
  [138, 79, 42], // #8a4f2a
  [232, 209, 166], // #e8d1a6
  [201, 171, 122], // #c9ab7a
  [176, 116, 70], // #b07446
  [90, 48, 24], // #5a3018
  [224, 69, 43], // #e0452b
  [181, 48, 30], // #b5301e
  [255, 165, 43], // #ffa52b
  [255, 208, 138], // #ffd08a
  [95, 154, 69], // #5f9a45
  [74, 125, 53], // #4a7d35
  [232, 144, 30], // #e8901e
  [188, 203, 224], // #bccbe0
  [224, 70, 60], // #e0463c
  [243, 154, 60], // #f39a3c
  [216, 54, 47], // #d8362f
  [255, 246, 234], // #fff6ea
  [31, 31, 31], // #1f1f1f
  [244, 201, 93], // #f4c95d
  [210, 40, 60], // #d2283c
  [169, 28, 46], // #a91c2e
  [246, 196, 69], // #f6c445
  [255, 243, 176], // #fff3b0
  [255, 250, 240], // #fffaf0
  [230, 220, 203], // #e6dccb
  [255, 138, 92], // #ff8a5c
  [255, 210, 189], // #ffd2bd
  [47, 59, 47], // #2f3b2f
  [217, 65, 43], // #d9412b
  [242, 154, 180], // #f29ab4
  [217, 128, 154], // #d9809a
  [255, 227, 234], // #ffe3ea
  [111, 155, 216], // #6f9bd8
  [87, 129, 189], // #5781bd
  [220, 234, 251], // #dceafb
  [210, 96, 58], // #d2603a
  [180, 76, 43], // #b44c2b
  [255, 217, 168], // #ffd9a8
  [177, 41, 63], // #b1293f
  [146, 31, 50], // #921f32
  [246, 239, 226], // #f6efe2
  [255, 214, 224], // #ffd6e0
], 'int')

// How far a point is outside an oval of half-width `w` and half-height `h`, roughly.
const oval = (q: vec2, w: number, h: number) => (length(vec2(q.x / max(w, 0.01), q.y / max(h, 0.01))) - 1) * min(w, h)

// How far a point is outside a box with rounded corners of radius `r`.
const roundBox = (q: vec2, w: number, h: number, r: number) => {
  const d = vec2(abs(q) - vec2(max(w - r, 0), max(h - r, 0)))
  return length(vec2(max(d.x, 0), max(d.y, 0))) + min(max(d.x, d.y), 0) - r
}

// How far a point is outside a triangle with its apex at the origin, pointing up, half
// its base `w` wide and `h` tall.
const triangle = (p0: vec2, w: number, h: number) => {
  const p = vec2(abs(p0.x), p0.y)
  const q = vec2(w, -h)
  const a = vec2(p - q * clamp(dot(p, q) / max(dot(q, q), 0.01), 0, 1))
  const b = vec2(p - q * vec2(clamp(p.x / max(q.x, 0.01), 0, 1), 1))
  const s = -sign(q.y)
  const d1 = vec2(dot(a, a), s * (p.x * q.y - p.y * q.x))
  const d2 = vec2(dot(b, b), s * (p.y - q.y))
  const d = vec2(min(d1.x, d2.x), min(d1.y, d2.y))
  return -sqrt(max(d.x, 0)) * sign(d.y)
}

// The sheet of stickers, painted once at the start: 20 cells of 96 by 96 texels side by
// side, each 40 units across.
const atlas = buffer({ size: [1920, 96], once: true, filter: 'linear' }, p => {
  const cell = clamp(floor(p.uv.x * ICONS), 0, ICONS - 1)
  const here = vec2((fract(p.uv.x * ICONS) - 0.5) * 40.0, (p.uv.y - 0.5) * 40.0)
  let colour = vec3(0)
  let alpha = 0
  const first = signed(START.at(cell))
  const count = signed(COUNT.at(cell))
  for (let j = 0; j < SLOTS; j++) {
    if (j >= count) {
      continue
    }
    const [packedKind, px2, py2, turn5] = PART.at(first + j)
    const [sx2, sy2, thick4, paint] = SIZE.at(first + j)
    const packed = signed(packedKind)
    const cuts = mod(packed, 2)
    const kindOf = (packed - cuts) / 2
    const centre = vec2(signed(px2) * 0.5, signed(py2) * 0.5)
    const dims = vec2(signed(sx2) * 0.5, signed(sy2) * 0.5)
    const thick = signed(thick4) * 0.25
    const angle = signed(turn5) * (PI / 36)
    const rel = vec2(here - centre)
    const c = cos(angle)
    const s = sin(angle)
    const lp = vec2(rel.x * c + rel.y * s, rel.y * c - rel.x * s)
    let d = 0
    if (kindOf < 0.5) {
      d = oval(lp, dims.x, dims.y)
    } else if (kindOf < 1.5) {
      d = roundBox(lp, dims.x, dims.y, thick)
    } else if (kindOf < 2.5) {
      const along = vec2(dims - centre)
      const h = clamp(dot(rel, along) / max(dot(along, along), 0.0001), 0, 1)
      d = length(vec2(rel - along * h)) - thick
    } else if (kindOf < 3.5) {
      d = abs(oval(lp, dims.x, dims.y)) - thick
    } else {
      d = triangle(lp, dims.x, dims.y) - thick
    }
    // About one texel of softening at the edge.
    const k = clamp(0.5 - d * 2.40, 0, 1)
    const [inkR, inkG, inkB] = PALETTE.at(signed(paint))
    const ink = vec3(signed(inkR), signed(inkG), signed(inkB)) / 255
    if (cuts > 0.5) {
      colour = vec3(colour * (1 - k))
      alpha = alpha * (1 - k)
    } else {
      colour = vec3(colour * (1 - k) + ink * k)
      alpha = alpha * (1 - k) + k
    }
  }
  return vec4(colour, alpha)
})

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

// Every colour leans a little towards the theme's soft blue-white, so all the things in a
// burst sit together as one family against the calm scene.
const HARMONY = vec3(0.86, 0.9, 0.96)

// The stickers: one small square each, so only the pixels under one do any work.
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
    // Every other direction, so five things still spread evenly around the press.
    const path = PATH.at(i * 2)
    const spinRow = SPIN.at(i * 2)
    // Each press starts the mix at a different slot, picked from where it landed.
    const shift = floor(fract(sin(ptr.at.x * 0.0731 + ptr.at.y * 0.1173) * 437.5) * RING)
    const row = clamp(floor(season.index + 0.5), 0, 3)
    const kind = KIND.at(row * RING + mod(i + shift, RING))
    const tumbles = TUMBLE.at(kind)
    const out = 1 - (1 - t / LIFE) * (1 - t / LIFE)
    const dist = path.z * out
    // Petals and leaves sway from side to side as they sink, like real ones on the air.
    const sway = tumbles * 5 * sin(t * 6 + i * 1.7) * out
    const centre = vec2(ptr.at.x + path.x * dist + sway, ptr.at.y + path.y * dist - 22 * t * t)
    // Petals and leaves tumble; the rest only rock a little, so they stay easy to recognise.
    const spin = tumbles > 0.5 ? spinRow.x + t * spinRow.y : 0.3 * sin(spinRow.x + t * spinRow.y * 1.5)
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
    const inside = step01(q)
    const uv = vec2((kind + 0.5 + clamp(q.x / 40.0, -0.5, 0.5)) / ICONS, 0.5 + clamp(q.y / 40.0, -0.5, 0.5))
    const sticker = atlas.sample(uv)
    // The back of a turning petal or leaf is a little darker.
    const back = flip < 0 ? 0.86 : 1
    const rgb = mix(vec3(sticker.xyz * back), vec3(HARMONY * sticker.w), 0.1)
    const a = sticker.w * inside * spot.b.x
    return vec4(rgb * inside * spot.b.x, a)
  },
)

// 1 inside the sticker's own square, 0 outside it, so a squeezed or grown sticker never
// picks up its neighbour on the sheet.
function step01(q: vec2) {
  return abs(q.x) < 19.5 && abs(q.y) < 19.5 ? 1 : 0
}

export default shader({ fps: 30, passes: [atlas, ring, items] })

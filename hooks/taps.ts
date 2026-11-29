// A soft burst of sakura petals wherever you press the Fuji scene, drawn on the GPU over
// the scene. The scene itself is never redrawn, so its own slow motion carries on.
// Each press sends out one faint ring and ten petals that drift outwards, sink a little
// and fade, all gone within about 1.2 seconds. Nothing flashes: one ring a press, and
// each petal crosses a spot once.

import { abs, clamp, cos, length, max, mix, picture, pointers, shader, sin, smoothstep, table, vec2, vec3, vec4 } from 'claude-code/shader'

const PETALS = 10
// Each petal's direction (cos, sin), how far it travels and its size, worked out ahead.
const PATH = table([
  [1.0000, 0.0000, 77.0, 9.75],
  [0.6333, 0.7739, 68.0, 8.71],
  [0.0484, 0.9988, 92.3, 8.60],
  [-0.3264, 0.9452, 60.1, 9.51],
  [-0.6410, 0.7676, 90.4, 10.64],
  [-0.9628, 0.2703, 71.2, 10.97],
  [-0.8300, -0.5578, 73.5, 10.22],
  [-0.0782, -0.9969, 88.8, 9.05],
  [0.5604, -0.8282, 60.5, 8.50],
  [0.8400, -0.5427, 93.2, 9.07],
])
// Each petal's starting turn, how fast it spins and how pale it is.
const SPIN = table([
  [0.0000, 2.0000, 0.500],
  [0.8850, 2.9463, 0.873],
  [1.5223, 1.3881, 0.003],
  [1.9033, 1.4493, 0.789],
  [2.2665, 2.9679, 0.611],
  [2.8679, 1.9248, 0.062],
  [3.7333, 1.0807, 0.972],
  [4.6341, 2.6696, 0.309],
  [5.3073, 2.4864, 0.283],
  [5.7096, 1.0159, 0.981],
])
const LIFE = 1.2

const taps = picture(p => {
  let colour = vec3(0)
  let alpha = 0

  for (const ptr of pointers) {
    const t = ptr.age
    if (ptr.down > 0.5 && t < LIFE) {
      const rel = vec2(p.point - ptr.at)
      const fade = 1 - smoothstep(0.55, LIFE, t)
      const out = 1 - (1 - t / LIFE) * (1 - t / LIFE)

      // One faint ring that widens and fades within 0.6 seconds.
      const ringT = clamp(t / 0.6, 0, 1)
      const ring = 1 - smoothstep(0, 2.2, abs(length(rel) - 12 - 58 * ringT))
      const ringA = ring * 0.45 * (1 - ringT)
      colour = vec3(colour + vec3(1, 1, 1) * ringA * (1 - alpha))
      alpha = alpha + ringA * (1 - alpha)

      for (let i = 0; i < PETALS; i++) {
        const path = PATH.at(i)
        const spinRow = SPIN.at(i)
        const dist = path.z * out
        // Petals drift outwards, then sink as they slow.
        const centre = vec2(path.x * dist, path.y * dist - 22 * t * t)
        const spin = spinRow.x + t * spinRow.y
        const cs = cos(spin)
        const sn = sin(spin)
        const d = vec2(rel - centre)
        const q = vec2(d.x * cs + d.y * sn, d.y * cs - d.x * sn)
        // A rounded petal, a little longer than wide, with a soft notch at its tip.
        const size = path.w
        const body = length(vec2(q.x / 0.62, q.y)) - size
        const notch = size * 0.32 - length(vec2(q.x, q.y - size * 1.02))
        const edge = max(body, notch)
        const a = (1 - smoothstep(-1, 1, edge)) * fade * 0.92
        const tint = mix(vec3(0.91, 0.45, 0.6), vec3(0.98, 0.72, 0.8), spinRow.z)
        colour = vec3(colour + tint * a * (1 - alpha))
        alpha = alpha + a * (1 - alpha)
      }
    }
  }

  return vec4(colour, alpha)
})

export default shader({ fps: 30, passes: [taps] })

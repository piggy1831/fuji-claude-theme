// Cute Japanese bursts: small vector icons that spring out from a point and fade within a
// second. Every icon is drawn here as plain shapes, centred on 0,0 and about 30 units wide.

import type { GardenKind } from '../types'

const PETAL = 'M0 -1 C -4.5 -4 -7 -11 -3.6 -15.5 L0 -13 L3.6 -15.5 C 7 -11 4.5 -4 0 -1 Z'

const ICONS = {
  sakura:
    [0, 72, 144, 216, 288].map(a => `<path fill="#f7b8cb" d="${PETAL}" transform="rotate(${a})"/>`).join('') +
    '<circle r="3.4" fill="#e0708f"/>',
  sushi:
    '<rect x="-15" y="-3" width="30" height="13" rx="6.5" fill="#fffaf0" stroke="#e6dccb" stroke-width="1"/>' +
    '<path d="M-16 -2 C -12 -13 12 -13 16 -2 C 8 1 -8 1 -16 -2 Z" fill="#ff8a5c"/>' +
    '<path d="M-8 -6 L-4 -9 M0 -6 L4 -9 M8 -6 L11 -8" stroke="#ffd2bd" stroke-width="1.6" stroke-linecap="round"/>' +
    '<rect x="-3" y="-9" width="6" height="19" rx="1" fill="#2f3b2f"/>',
  onigiri:
    '<path d="M0 -15 C 6 -15 16 5 14 10 C 12 14 -12 14 -14 10 C -16 5 -6 -15 0 -15 Z" fill="#fffdf7" stroke="#e8e0d0" stroke-width="1"/>' +
    '<rect x="-8" y="2" width="16" height="11" rx="2" fill="#263326"/>' +
    '<circle cx="-5" cy="-3" r="1.3" fill="#2b2b2b"/><circle cx="5" cy="-3" r="1.3" fill="#2b2b2b"/>' +
    '<path d="M-2 0 Q 0 2 2 0" stroke="#2b2b2b" stroke-width="1.1" fill="none" stroke-linecap="round"/>',
  kimono:
    '<path d="M-6 -14 L6 -14 L16 -8 L13 -2 L8 -5 L8 14 L-8 14 L-8 -5 L-13 -2 L-16 -8 Z" fill="#e45b7a"/>' +
    '<path d="M-6 -14 L0 -5 L6 -14" stroke="#ffffff" stroke-width="2.2" fill="none" stroke-linejoin="round"/>' +
    '<rect x="-8" y="0" width="16" height="5" fill="#f4c95d"/>' +
    '<circle cx="-4" cy="9" r="1.4" fill="#ffd6e0"/><circle cx="3" cy="11" r="1.4" fill="#ffd6e0"/><circle cx="11" cy="-7" r="1.2" fill="#ffd6e0"/>',
  fan:
    '<path d="M0 10 L-17 -8 A 22 22 0 0 1 17 -8 Z" fill="#f6d8a8"/>' +
    '<path d="M-17 -8 A 22 22 0 0 1 17 -8" stroke="#d9412b" stroke-width="3" fill="none"/>' +
    '<path d="M0 10 L-9 -12 M0 10 L0 -13 M0 10 L9 -12" stroke="#c9a46a" stroke-width="1"/>' +
    '<circle cx="0" cy="10" r="2" fill="#7a4b2a"/>',
  lantern:
    '<rect x="-6" y="-17" width="12" height="4" rx="1" fill="#2b2b2b"/><rect x="-6" y="13" width="12" height="4" rx="1" fill="#2b2b2b"/>' +
    '<ellipse rx="11" ry="14" fill="#e0463c"/>' +
    '<path d="M-10 -6 Q 0 -8 10 -6 M-11 0 Q 0 -2 11 0 M-10 6 Q 0 4 10 6" stroke="#b8322a" stroke-width="1.2" fill="none"/>',
  daruma:
    '<circle r="14" fill="#d8362f"/><ellipse cy="-2" rx="8" ry="7" fill="#fff6ea"/>' +
    '<circle cx="-3" cy="-3" r="1.6" fill="#1f1f1f"/><circle cx="3" cy="-3" r="1.6" fill="#1f1f1f"/>' +
    '<path d="M-2.5 1.5 Q 0 3 2.5 1.5" stroke="#1f1f1f" stroke-width="1" fill="none"/>' +
    '<path d="M-6 9 Q 0 12 6 9" stroke="#f4c95d" stroke-width="2" fill="none" stroke-linecap="round"/>',
  torii:
    '<rect x="-16" y="-14" width="32" height="4" rx="2" fill="#d9412b"/><rect x="-12" y="-7" width="24" height="3" fill="#d9412b"/>' +
    '<rect x="-10" y="-10" width="3.5" height="25" fill="#d9412b"/><rect x="6.5" y="-10" width="3.5" height="25" fill="#d9412b"/>',
} as const

type Icon = keyof typeof ICONS

const SETS: Record<GardenKind, Icon[]> = {
  sakura: ['sakura', 'sakura', 'sakura', 'sakura', 'sakura', 'sakura', 'sakura', 'sakura'],
  sushi: ['sushi', 'onigiri', 'sushi', 'onigiri', 'sushi', 'onigiri', 'sushi', 'sakura'],
  kimono: ['kimono', 'fan', 'lantern', 'kimono', 'fan', 'lantern', 'kimono', 'sakura'],
  surprise: ['sakura', 'sushi', 'kimono', 'fan', 'onigiri', 'lantern', 'daruma', 'torii'],
}

// Stable variety from a number, never random per frame.
const seeded = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

// A burst of icons from one point. `x` and `y` place it, as a percentage of the drawing's
// width and height; `spread` is how far the icons travel, in the drawing's own units.
// Each icon pops out, drifts a little and fades, all within about 1.2 seconds, once.
export const burstMarkup = (id: number, x: number, y: number, kind: GardenKind, spread = 95) => {
  const tag = `b${Math.abs(Math.round(id)) % 1000000}`
  const icons = SETS[kind]
  let css = ''
  let items = ''
  icons.forEach((icon, i) => {
    const angle = (i / icons.length) * Math.PI * 2 + (seeded(id + i) - 0.5) * 0.5
    const dist = spread * (0.75 + seeded(id + i + 50) * 0.45)
    const dx = Math.cos(angle) * dist
    const dy = Math.sin(angle) * dist
    const turn = Math.round((seeded(id + i + 90) - 0.5) * 70)
    const scale = (0.85 + seeded(id + i + 130) * 0.4).toFixed(2)
    const delay = Math.round(seeded(id + i + 170) * 120)
    const name = `${tag}i${i}`
    // Each icon pops out from the tap, drifts a little and fades away, once. At rest it is
    // hidden, so a burst never sticks on screen when motion is turned off.
    css +=
      `.${name} { opacity: 0; animation: ${name} 1.2s cubic-bezier(0.23, 1, 0.32, 1) ${delay}ms 1 both; }\n` +
      `@keyframes ${name} {\n` +
      `  0% { opacity: 0; transform: translate(0px, 0px) scale(0.2) rotate(0deg); }\n` +
      `  18% { opacity: 1; }\n` +
      `  65% { opacity: 1; transform: translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${scale}) rotate(${turn}deg); }\n` +
      `  100% { opacity: 0; transform: translate(${(dx * 1.08).toFixed(1)}px, ${(dy * 1.08 + 14).toFixed(1)}px) scale(${scale}) rotate(${turn}deg); }\n` +
      `}\n`
    items += `<g class="${name}">${ICONS[icon]}</g>`
  })
  css +=
    `.${tag}r { opacity: 0; transform-box: fill-box; transform-origin: center; animation: ${tag}r 0.7s ease-out 1 forwards; }\n` +
    `@keyframes ${tag}r { 0% { opacity: 0.6; transform: scale(0.3); } 100% { opacity: 0; transform: scale(1.6); } }\n`
  return (
    `<svg x="${(x * 100).toFixed(2)}%" y="${(y * 100).toFixed(2)}%" width="1" height="1" overflow="visible">` +
    `<style>${css}</style>` +
    `<circle class="${tag}r" r="26" fill="none" stroke="#ffffff" stroke-width="2"/>` +
    `${items}</svg>`
  )
}

// The Fuji garden panel's own small picture: no second mountain, just a soft sky in the
// season's light with things drifting down through it: sakura petals in spring, green
// leaves in summer, red and gold maple leaves in autumn and snow in winter. Each one sinks,
// sways and turns at its own pace, so the panel feels alive without asking for attention.
export type GardenSeason = 'spring' | 'summer' | 'autumn' | 'winter'

const SKY: Record<GardenSeason, [string, string]> = {
  spring: ['#fbe9f0', '#f6f9fc'],
  summer: ['#e4f2e7', '#f5fbf7'],
  autumn: ['#fbecdc', '#f8f4ee'],
  winter: ['#d3e0ef', '#eef3f9'],
}

const MAPLE =
  'M0 -9 L2 -4 L7 -6 L5 -1 L9 1 L4 2 L5 7 L0 4 L-5 7 L-4 2 L-9 1 L-5 -1 L-7 -6 L-2 -4 Z'
const LEAF = 'M0 -8 C 5 -4 5 4 0 8 C -5 4 -5 -4 0 -8 Z'

const drifter = (season: GardenSeason, i: number) => {
  const tone = seeded(i * 7 + 3)
  if (season === 'spring') {
    const fill = tone < 0.5 ? '#f7b8cb' : '#fbd3df'
    return `<path d="${PETAL}" fill="${fill}" transform="translate(0 8) scale(0.85)"/>`
  }
  if (season === 'summer') {
    const fill = tone < 0.5 ? '#7fb26a' : '#5f9a45'
    return `<path d="${LEAF}" fill="${fill}"/><path d="M0 -7 L0 7" stroke="#4a7d35" stroke-width="0.7"/>`
  }
  if (season === 'autumn') {
    const fill = tone < 0.4 ? '#e0452b' : tone < 0.75 ? '#f08a2c' : '#f4c045'
    return `<path d="${MAPLE}" fill="${fill}"/><path d="M0 3 L0 10" stroke="${fill}" stroke-width="1"/>`
  }
  const r = (2.6 + tone * 2.4).toFixed(1)
  return `<circle r="${r}" fill="#ffffff" opacity="0.95"/><circle r="${(Number(r) * 0.45).toFixed(1)}" cx="-0.6" cy="-0.6" fill="#ffffff"/>`
}

export const gardenScene = (season: GardenSeason) => {
  const [top, bottom] = SKY[season]
  const count = season === 'winter' ? 18 : 12
  // Snow falls slowly and nearly straight; petals and leaves sway and tumble more.
  const swayBy = season === 'winter' ? 6 : 16
  const turnBy = season === 'winter' ? 0 : 160
  let css =
    `@keyframes gfall { from { transform: translateY(-24px); } to { transform: translateY(228px); } }\n` +
    `@keyframes gsway { from { transform: translateX(-${swayBy}px) rotate(-${turnBy / 2}deg); } ` +
    `to { transform: translateX(${swayBy}px) rotate(${turnBy / 2}deg); } }\n`
  let items = ''
  for (let i = 0; i < count; i++) {
    const x = Math.round(12 + seeded(i * 17.3 + 11) * 276)
    const fall = (season === 'winter' ? 11 : 8) + seeded(i * 29.1 + 23) * 5
    const sway = 2.4 + seeded(i * 7.7 + 37) * 2
    const delay = -(seeded(i * 41.9 + 51) * fall)
    const size = (0.75 + seeded(i * 13.1 + 67) * 0.5).toFixed(2)
    css +=
      `.gf${i} { animation: gfall ${fall.toFixed(1)}s linear ${delay.toFixed(1)}s infinite; }\n` +
      `.gs${i} { animation: gsway ${sway.toFixed(1)}s ease-in-out ${(-sway * seeded(i * 23.3 + 81)).toFixed(1)}s infinite alternate; }\n`
    items +=
      `<g transform="translate(${x} 0)"><g class="gf${i}"><g class="gs${i}">` +
      `<g transform="scale(${size})">${drifter(season, i)}</g></g></g></g>`
  }
  return (
    `<defs><linearGradient id="gsky-${season}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
    `<style>${css}</style>` +
    `<rect width="100%" height="100%" fill="url(#gsky-${season})"/>` +
    items
  )
}

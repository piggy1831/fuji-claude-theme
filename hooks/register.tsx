import { atom, read, update } from 'claude-code'
import type { Register, ThemeMessageRule, ThemeSetArgs } from 'claude-code'

import type { Burst, GardenBurst, GardenKind } from '../types'
import { burstMarkup, GARDEN_SCENE } from './bursts.js'
import { makeColors } from './make-colors.js'

// Calm white and dark blue, with a living Mount Fuji scene that follows the season in Japan:
// spring blossom, summer green, autumn maple, winter snow, with swans on the lake.
const { theme, problems } = makeColors({
  label: 'Fuji serenity',
  roles: { accent: '#3f6fa3', danger: '#b8402c', success: '#3f7d5a', warning: '#b07a1c', pro: '#5f5a9c' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#eef3f8',
        'surface-1': '#f6f9fc',
        'surface-2': '#ffffff',
        'text-primary': '#14233a',
        'text-secondary': '#3a5068',
        'text-muted': '#566d84',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0b1628',
        'surface-1': '#112039',
        'surface-2': '#172a48',
        'surface-3': '#1c3255',
        'text-primary': '#e8f0fa',
        'text-secondary': '#b7c8dc',
        'text-muted': '#8ea3bb',
      },
    },
  },
})

type Season = 'spring' | 'summer' | 'autumn' | 'winter'
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']

// Japan's seasons by month (0 = January): Mar-May spring, Jun-Aug summer,
// Sep-Nov autumn, Dec-Feb winter.
const seasonOf = (month: number): Season =>
  month >= 2 && month <= 4 ? 'spring' : month >= 5 && month <= 7 ? 'summer' : month >= 8 && month <= 10 ? 'autumn' : 'winter'

// Claude's replies sit on a "liquid glass" card: a see-through white sheen with a bright
// edge and a soft shadow, so the scene shows through but the words stay clear. The words
// use the theme's own text colour, which follows light and dark mode. The person's own
// messages keep the app's normal bubble.
const GLASS_REPLY: ThemeMessageRule = {
  color: 'text-primary',
  backgroundColor: 'rgba(255, 255, 255, 0.24)',
  fill: {
    gradient: {
      stops: ['rgba(255, 255, 255, 0.36)', 'rgba(255, 255, 255, 0.14)'],
      angle: 160,
    },
  },
  borderColor: 'rgba(255, 255, 255, 0.6)',
  borderWidth: 1,
  radius: 18,
  padding: 16,
  shadow: { x: 0, y: 6, blur: 18, color: 'rgba(20, 35, 58, 0.14)' },
}

const lookFor = (season: Season, withStyle = true): ThemeSetArgs => ({
  colors: theme,
  backdrop: { scene: `fuji-${season}`, glass: { blur: 4, opacity: 0.35 } },
  ...(withStyle ? { style: { AssistantMessage: GLASS_REPLY } } : {}),
})

// Stable per-item variety, never random per frame.
const seeded = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

const polar = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`
}

// A Japanese maple leaf: seven pointed lobes with small teeth, tip up, stem down.
// Each lobe: [angle in degrees, length].
const LOBES: Array<[number, number]> = [
  [-120, 11], [-80, 16], [-40, 19], [0, 21], [40, 19], [80, 16], [120, 11],
]
const MAPLE = (() => {
  let d = `M${polar(4, -165)}`
  let previous: number | undefined
  for (const [a, r] of LOBES) {
    if (previous !== undefined) {
      d += ` L${polar(5.5, (previous + a) / 2)}`
    }
    d +=
      ` L${polar(0.6 * r, a - 11)} L${polar(0.66 * r, a - 8)} L${polar(0.84 * r, a - 6)}` +
      ` L${polar(0.86 * r, a - 3.5)} L${polar(r, a)} L${polar(0.86 * r, a + 3.5)}` +
      ` L${polar(0.84 * r, a + 6)} L${polar(0.66 * r, a + 8)} L${polar(0.6 * r, a + 11)}`
    previous = a
  }
  return `${d} L${polar(4, 165)} Z`
})()
const VEINS = LOBES.map(([a, r]) => `M0 2 L${polar(0.82 * r, a)}`).join(' ')

const mapleLeaf = (tone: number) =>
  `<path class="stem" d="M0 4 L0 13"/><path class="m${tone}" d="${MAPLE}"/><path class="vein" d="${VEINS}"/>`

// A cherry blossom: five notched petals, a deep pink centre and stamens.
const PETAL = 'M0 -1 C -4.5 -4 -7 -11 -3.6 -15.5 L0 -13 L3.6 -15.5 C 7 -11 4.5 -4 0 -1 Z'
const sakura = (tone: number) =>
  [0, 72, 144, 216, 288].map(a => `<path class="pt${tone}" d="${PETAL}" transform="rotate(${a})"/>`).join('') +
  '<circle class="ctr" r="3.2"/>' +
  [36, 108, 180, 252, 324].map(a => `<circle class="stamen" cx="${polar(5.5, a).replace(' ', '" cy="')}" r="0.9"/>`).join('')

type Leaf = [x: number, y: number, size: number, turn: number, tone: 1 | 2 | 3]

// Each leaf and blossom shape, in its three tones, drawn once and reused by every leaf.
const LEAF_DEFS = ([1, 2, 3] as const)
  .map(t => `<g id="lf${t}">${mapleLeaf(t)}</g><g id="sk${t}">${sakura(t)}</g>`)
  .join('')

// The left branch and its twigs, as curves: [start, bend, end]. The leaves grow along them.
type Pt = [number, number]
const LEFT_CURVES: Array<[Pt, Pt, Pt]> = [
  [[-20, 40], [90, 50], [210, 78]],
  [[205, 77], [330, 108], [440, 150]],
  [[150, 66], [190, 106], [232, 150]],
  [[300, 100], [330, 80], [360, 70]],
  [[90, 52], [70, 90], [52, 120]],
  [[260, 92], [250, 125], [268, 160]],
  [[380, 125], [400, 150], [395, 178]],
]

const onCurve = ([a, b, c]: [Pt, Pt, Pt], t: number): Pt => [
  (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0],
  (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1],
]

// Lush, full branches: clusters of leaves of mixed sizes and colours grow all along each
// branch and twig, mostly hanging a little below it, thickest towards the tips.
const LEFT: Leaf[] = (() => {
  const out: Leaf[] = []
  let n = 0
  LEFT_CURVES.forEach((curve, c) => {
    const steps = c < 2 ? 9 : 5
    for (let k = 1; k <= steps; k++) {
      const [x, y] = onCurve(curve, k / steps)
      const perCluster = 2 + Math.floor(seeded(c * 31 + k) * 3)
      for (let j = 0; j < perCluster; j++, n++) {
        const dx = (seeded(n + 701) - 0.5) * 30
        const dy = (seeded(n + 733) - 0.25) * 30
        const size = 0.65 + seeded(n + 767) * 0.6
        const turn = (seeded(n + 797) - 0.5) * 120
        const tone = (1 + Math.floor(seeded(n + 829) * 3)) as 1 | 2 | 3
        out.push([Math.round(x + dx), Math.round(y + dy), size, turn, tone])
      }
    }
  })
  return out
})()

// The right branch mirrors the left with small differences, so it doesn't look copied.
const RIGHT: Leaf[] = LEFT.map(([x, y, s, r, t], i) => [
  Math.round(1600 - x + (seeded(i + 401) - 0.5) * 24),
  Math.round(y + (seeded(i + 431) - 0.5) * 14),
  s * (0.9 + seeded(i + 461) * 0.2),
  -r + (seeded(i + 491) - 0.5) * 30,
  (((t + i) % 3) + 1) as 1 | 2 | 3,
])

// What hangs on the branches. The leaves move together with their branch's slow sway
// rather than each on its own: hundreds of separate animations make the scene too heavy,
// and the app then holds the whole scene still.
const decorate = (season: Season, list: Leaf[]) =>
  list
    .map(([x, y, s, r, t]) => {
      if (season === 'winter') {
        return `<ellipse class="clump" cx="${x}" cy="${y - 4}" rx="${(11 * s).toFixed(1)}" ry="${(4 * s).toFixed(1)}"/>`
      }
      // Each leaf or blossom reuses one shape drawn once in the scene's defs.
      const shape = season === 'spring' ? `<use href="#sk${t}"/>` : `<use href="#lf${t}"/>`
      return `<g transform="translate(${x} ${y}) rotate(${r.toFixed(1)}) scale(${s.toFixed(2)})">${shape}</g>`
    })
    .join('')

// Tapered branches with small twigs.
const BRANCH_LEFT =
  '<path class="br" d="M-20 40 Q 90 50 210 78"/><path class="br2" d="M205 77 Q 330 108 440 150"/>' +
  '<path class="br3" d="M150 66 Q 190 106 232 150"/><path class="br3" d="M300 100 Q 330 80 360 70"/>' +
  '<path class="br3" d="M90 52 Q 70 90 52 120"/>' +
  '<path class="br3" d="M260 92 Q 250 125 268 160"/><path class="br3" d="M380 125 Q 400 150 395 178"/>'
const BRANCH_RIGHT =
  '<path class="br" d="M1620 40 Q 1510 50 1390 78"/><path class="br2" d="M1395 77 Q 1270 108 1160 150"/>' +
  '<path class="br3" d="M1450 66 Q 1410 106 1368 150"/><path class="br3" d="M1300 100 Q 1270 80 1240 70"/>' +
  '<path class="br3" d="M1510 52 Q 1530 90 1548 120"/>' +
  '<path class="br3" d="M1340 92 Q 1350 125 1332 160"/><path class="br3" d="M1220 125 Q 1200 150 1205 178"/>'
const SNOWLINE_LEFT = '<path class="snowline" d="M-20 35 Q 90 45 210 73"/><path class="snowline thin" d="M205 72 Q 330 103 440 145"/>'
const SNOWLINE_RIGHT = '<path class="snowline" d="M1620 35 Q 1510 45 1390 73"/><path class="snowline thin" d="M1395 72 Q 1270 103 1160 145"/>'

// Snow down to about 45% of Fuji's height (autumn). The lower edge is uneven: snow tongues
// of different widths and lengths run down the gullies, with small notches along the bays.
const SNOW =
  'M975 335 Q1000 326 1025 335 L1252 479 ' +
  'L1240 496 L1236 512 L1228 500 L1220 503 L1214 524 L1209 540 L1203 522 L1196 506 ' +
  'L1186 499 L1178 505 L1171 498 L1162 510 L1156 532 L1150 568 L1144 540 L1140 516 ' +
  'L1132 504 L1124 508 L1116 500 L1108 512 L1103 526 L1097 510 L1088 503 L1079 506 ' +
  'L1072 520 L1066 548 L1061 527 L1056 510 L1047 504 L1040 511 L1033 505 L1026 518 ' +
  'L1020 540 L1014 572 L1008 598 L1003 568 L998 540 L993 516 L985 506 L976 510 ' +
  'L969 503 L961 514 L955 530 L949 512 L941 505 L932 509 L925 522 L919 545 L914 562 ' +
  'L909 538 L904 516 L896 506 L887 511 L879 504 L871 513 L866 526 L860 510 L851 505 ' +
  'L843 512 L836 532 L831 550 L826 528 L820 511 L811 504 L803 509 L795 503 L787 511 ' +
  'L782 520 L776 507 L768 500 L760 496 L736 492 Z'

// A snow streak left in a gully: it runs away from the summit, tapers at both ends and
// has a slightly wavy edge.
const streak = (x: number, y: number, len: number, w: number, seed: number) => {
  const dx = x - 1000
  const dy = y - 330
  const n = Math.hypot(dx, dy)
  const ux = dx / n
  const uy = dy / n
  const steps = 7
  const left: string[] = []
  const right: string[] = []
  for (let k = 0; k <= steps; k++) {
    const t = k / steps
    const half = w * Math.sin(Math.PI * t) * (0.75 + seeded(seed + k) * 0.5)
    const cx = x + ux * len * t
    const cy = y + uy * len * t
    left.push(`${(cx - uy * half).toFixed(1)} ${(cy + ux * half).toFixed(1)}`)
    right.push(`${(cx + uy * half).toFixed(1)} ${(cy - ux * half).toFixed(1)}`)
  }
  return `M${left.join(' L')} L${right.reverse().join(' L')} Z`
}

// Summer: little snow, unevenly spread. A ragged cap that reaches lower on the shaded side,
// and thin streaks of different lengths left in the gullies further down.
const SNOW_SUMMER =
  'M949 352 L958 360 L952 372 L944 392 L962 368 L972 380 L968 410 L980 372 L990 378 L994 440 ' +
  'L998 380 L1008 372 L1016 396 L1022 370 L1034 378 L1046 420 L1042 372 L1052 368 L1064 384 ' +
  'L1072 430 L1078 388 L1088 380 L1096 380 L1025 335 Q1000 326 975 335 Z ' +
  [
    streak(936, 418, 46, 3.2, 801),
    streak(912, 452, 30, 2.4, 811),
    streak(1062, 442, 52, 3.4, 821),
    streak(1102, 418, 64, 3.8, 831),
    streak(1134, 446, 40, 2.8, 841),
    streak(1016, 452, 34, 2.2, 851),
  ].join(' ')

const scaleAbout = (kx: number, ky: number) =>
  `matrix(${kx} 0 0 ${ky} ${(1000 * (1 - kx)).toFixed(1)} ${(330 * (1 - ky)).toFixed(1)})`

const SNOW_DEF: Record<Season, { path: string; transform: string }> = {
  spring: { path: SNOW, transform: scaleAbout(1.15, 1.1) },
  summer: { path: SNOW_SUMMER, transform: scaleAbout(1, 1) },
  autumn: { path: SNOW, transform: scaleAbout(1, 1) },
  winter: { path: SNOW, transform: scaleAbout(1.55, 1.45) },
}

const MOUNTAIN = 'M420 700 L975 335 Q1000 326 1025 335 L1600 700 Z'
const SHADOW = 'M1000 332 L1025 335 L1600 700 L1080 700 Z'

// A tree line along the shore with small uneven crowns.
const TREES = (() => {
  let d = 'M0 718 L0 706'
  for (let x = 0; x < 1600; x += 22) {
    const top = 694 - seeded(x) * 9
    d += ` Q${x + 11} ${top.toFixed(1)} ${x + 22} 706`
  }
  return `${d} L1600 718 Z`
})()

// Overlapping tree crowns of mixed sizes: mostly dark, some in the season's colour.
const CROWNS = (() => {
  // Dark crowns first, coloured ones on top, so no crescent slivers show.
  let dark = ''
  let out = ''
  for (let i = 0, x = -6; x < 1610; i++) {
    const rx = 7 + seeded(i + 11) * 8
    const ry = 6 + seeded(i + 23) * 6
    const cy = 708 - seeded(i + 37) * 7
    const pick = seeded(i + 53)
    const cls = pick < 0.58 ? 'tr' : pick < 0.74 ? 'au1' : pick < 0.88 ? 'au2' : 'au3'
    const crown = `<ellipse class="${cls}" cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}"/>`
    if (cls === 'tr') {
      dark += crown
    } else {
      out += crown
    }
    x += rx * (0.9 + seeded(i + 71) * 0.6)
  }
  return dark + out
})()

// A swan facing left: body, raised wing, S-shaped neck, head and beak.
const SWAN =
  '<path class="swb" d="M-22 0 C -20 -10 8 -14 24 -10 C 30 -9 34 -14 36 -16 C 34 -6 30 2 22 4 L -16 4 C -20 3 -23 2 -22 0 Z"/>' +
  '<path class="sww" d="M-8 -6 C 2 -15 18 -15 30 -13 C 20 -8 6 -4 -8 -6 Z"/>' +
  '<path class="swn" d="M-12 -6 C -6 -16 -24 -22 -20 -32"/>' +
  '<ellipse class="swb" cx="-21" cy="-33" rx="4.6" ry="3.6"/>' +
  '<path class="swk" d="M-25 -33.5 L-31.5 -31.5 L-25 -30.5 Z"/>' +
  '<circle class="swe" cx="-22" cy="-34" r="0.9"/>'

// A swan on the water, with its reflection and slow ripples. It floats and bobs gently.
const swan = (x: number, y: number, s: number, cls: string) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><g class="${cls}"><g class="bob">` +
  '<ellipse class="ring r1" cx="4" cy="5" rx="34" ry="5"/><ellipse class="ring r2" cx="4" cy="5" rx="34" ry="5"/>' +
  `<g class="swr" transform="matrix(1 0 0 -0.7 0 7.8)">${SWAN}</g>${SWAN}</g></g></g>`

const SWANS = swan(330, 792, 1.35, 'swim1') + swan(410, 812, 1.1, 'swim2') + swan(1250, 840, 1.15, 'swim3')

// A few birds crossing the sky now and then, wings beating slowly.
const BIRD = '<path class="bird" d="M-9 0 Q -4.5 -5 0 0 Q 4.5 -5 9 0"/>'
const BIRDS =
  '<g transform="translate(1720 225)"><g class="flock">' +
  [[0, 0, 'w1'], [26, 14, 'w2'], [48, -6, 'w3']]
    .map(([dx, dy, w]) => `<g transform="translate(${dx} ${dy})"><g class="${w}">${BIRD}</g></g>`)
    .join('') +
  '</g></g>'

// Things that drift down: petals in spring, maple leaves in autumn, light snow in winter.
// Petals and leaves keep to the sides, away from the words in the middle.
const fallers = (season: Season) => {
  if (season === 'summer') {
    return { svg: '', css: '' }
  }
  const count = season === 'winter' ? 16 : season === 'spring' ? 8 : 6
  let svg = ''
  let css = ''
  for (let i = 0; i < count; i++) {
    const a = seeded(i + 601)
    const x =
      season === 'winter' ? 20 + a * 1560 : i % 2 === 0 ? 40 + a * 380 : 1180 + a * 380
    const base = season === 'winter' ? 28 : 22
    const dur = (base + seeded(i + 631) * 8).toFixed(1)
    const delay = (-seeded(i + 661) * Number(dur)).toFixed(1)
    const shape =
      season === 'winter'
        ? `<circle class="flake" r="${(1.8 + seeded(i + 691) * 1.4).toFixed(1)}"/>`
        : season === 'spring'
          ? `<path class="pt${1 + (i % 3)}" d="${PETAL}" transform="scale(0.8)"/>`
          : `<g transform="scale(0.55)">${mapleLeaf(1 + (i % 3))}</g>`
    svg += `<g transform="translate(${x.toFixed(1)} -60)"><g class="fall${i}"><g class="dr${i % 3}">${shape}</g></g></g>`
    css += `.fall${i} { animation: fall ${dur}s linear ${delay}s infinite; }\n`
  }
  return { svg, css }
}

// The autumn look is the base; each season overrides a few colours.
const BASE_LIGHT = `
.s1 { stop-color: #c9dbee; }
.s2 { stop-color: #eaeff3; }
.s3 { stop-color: #f6ead8; }
.s4 { stop-color: #f2e8dc; }
.fl1 { stop-color: #b0c1d5; }
.fl2 { stop-color: #9cb0c7; }
.fr1 { stop-color: #93a7bf; }
.fr2 { stop-color: #879cb5; }
.sn1 { stop-color: #ffffff; }
.sn2 { stop-color: #edf2f8; }
.ss1 { stop-color: #e2e9f2; }
.ss2 { stop-color: #cfdae7; }
.hz1 { stop-color: #e9eef3; stop-opacity: 0; }
.hz2 { stop-color: #e9eef3; stop-opacity: 0.4; }
.lk1 { stop-color: #cddbe9; }
.lk2 { stop-color: #e4ecf4; }
.c1 { stop-color: #ffffff; stop-opacity: 0.95; }
.c2 { stop-color: #ffffff; stop-opacity: 0.55; }
.c3 { stop-color: #ffffff; stop-opacity: 0; }
.cg1 { stop-color: #f7deaf; stop-opacity: 0.95; }
.cg2 { stop-color: #f7deaf; stop-opacity: 0.5; }
.cg3 { stop-color: #f7deaf; stop-opacity: 0; }
.hf { fill: #b4c4d6; }
.hn { fill: #9bafc5; }
.tr { fill: #6b7c8f; }
.au1 { fill: #d9a441; }
.au2 { fill: #cf6d34; }
.au3 { fill: #b84a2e; }
.refl { opacity: 0.2; }
.ridge { stroke: #c9d5e3; stroke-width: 2; fill: none; stroke-linecap: round; opacity: 0.6; }
.sh { fill: #ffffff; opacity: 0.55; }
.br { stroke: #5a4842; stroke-width: 9; fill: none; stroke-linecap: round; }
.br2 { stroke: #5a4842; stroke-width: 5.5; fill: none; stroke-linecap: round; }
.br3 { stroke: #5a4842; stroke-width: 3; fill: none; stroke-linecap: round; }
.m1 { fill: #c8442c; }
.m2 { fill: #dd6a35; }
.m3 { fill: #e8913f; }
.vein { fill: none; stroke: #3a1a10; stroke-width: 0.8; opacity: 0.3; }
.stem { fill: none; stroke: #6b3a28; stroke-width: 1.4; stroke-linecap: round; }
.pt1 { fill: #f7c6d4; }
.pt2 { fill: #fbdbe5; }
.pt3 { fill: #f2b0c4; }
.ctr { fill: #e07a96; }
.stamen { fill: #b8405f; }
.clump { fill: #ffffff; }
.snowline { fill: none; stroke: #ffffff; stroke-width: 4; stroke-linecap: round; }
.snowline.thin { stroke-width: 2.5; }
.flake { fill: #ffffff; opacity: 0.85; }
.swb { fill: #fbfcfe; }
.sww { fill: #e3e9f1; }
.swn { fill: none; stroke: #fbfcfe; stroke-width: 4.5; stroke-linecap: round; }
.swk { fill: #e07b2c; }
.swe { fill: #1d2733; }
.swr { opacity: 0.3; }
.ring { fill: none; stroke: #ffffff; stroke-width: 1.2; opacity: 0; }
.bird { fill: none; stroke: #3d4e63; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
`

const BASE_DARK = `
.s1 { stop-color: #0a1426; }
.s2 { stop-color: #1b2a47; }
.s3 { stop-color: #36384d; }
.s4 { stop-color: #2a3550; }
.fl1 { stop-color: #3b5277; }
.fl2 { stop-color: #2c4062; }
.fr1 { stop-color: #2c4167; }
.fr2 { stop-color: #23365a; }
.sn1 { stop-color: #e3ebf5; }
.sn2 { stop-color: #c8d5e5; }
.ss1 { stop-color: #aebdd1; }
.ss2 { stop-color: #94a6bd; }
.hz1 { stop-color: #1d2b47; stop-opacity: 0; }
.hz2 { stop-color: #1d2b47; stop-opacity: 0.8; }
.lk1 { stop-color: #15264a; }
.lk2 { stop-color: #0c1930; }
.c1 { stop-color: #8a97ae; stop-opacity: 0.6; }
.c2 { stop-color: #8a97ae; stop-opacity: 0.3; }
.c3 { stop-color: #8a97ae; stop-opacity: 0; }
.cg1 { stop-color: #9a8466; stop-opacity: 0.6; }
.cg2 { stop-color: #9a8466; stop-opacity: 0.3; }
.cg3 { stop-color: #9a8466; stop-opacity: 0; }
.hf { fill: #22355a; }
.hn { fill: #1a2b4b; }
.tr { fill: #111c31; }
.au1 { fill: #8c6a2e; }
.au2 { fill: #8a4526; }
.au3 { fill: #7a3222; }
.refl { opacity: 0.28; }
.ridge { stroke: #b5c3d4; }
.sh { fill: #8aa3c4; opacity: 0.25; }
.br, .br2, .br3 { stroke: #2a201d; }
.m1 { fill: #8f2f22; }
.m2 { fill: #a8482a; }
.m3 { fill: #b8692f; }
.vein { stroke: #1a0a05; opacity: 0.35; }
.stem { stroke: #3a2016; }
.pt1 { fill: #b98597; }
.pt2 { fill: #c99aaa; }
.pt3 { fill: #a86c80; }
.ctr { fill: #7a3a4c; }
.stamen { fill: #5f2a3a; }
.clump { fill: #d6e1ee; }
.snowline { stroke: #d6e1ee; }
.flake { fill: #dfe8f3; opacity: 0.6; }
.swb { fill: #d6dfeb; }
.sww { fill: #b9c5d4; }
.swn { stroke: #d6dfeb; }
.swk { fill: #a8582a; }
.swe { fill: #0b1320; }
.swr { opacity: 0.25; }
.ring { stroke: #8aa3c4; }
.bird { stroke: #9fb0c6; }
`

const SEASON_CSS: Record<Season, { light: string; dark: string }> = {
  autumn: { light: '', dark: '' },
  spring: {
    light: `
.s3 { stop-color: #f6e4e9; }
.s4 { stop-color: #f3e6ea; }
.cg1, .cg2, .cg3 { stop-color: #f6d9e2; }
.au1 { fill: #e8a9bd; }
.au2 { fill: #f2c4d2; }
.au3 { fill: #8fb07a; }
.tr { fill: #5f7b6a; }
`,
    dark: `
.s3 { stop-color: #3a3346; }
.cg1, .cg2, .cg3 { stop-color: #8a6f7c; }
.au1 { fill: #8a5a6a; }
.au2 { fill: #9a6f7d; }
.au3 { fill: #3f5a44; }
.tr { fill: #121d2b; }
`,
  },
  summer: {
    light: `
.s1 { stop-color: #bcd6ef; }
.s3 { stop-color: #eef3f2; }
.s4 { stop-color: #e8f0ee; }
.cg1, .cg2, .cg3 { stop-color: #ffffff; }
.fl1 { stop-color: #8297b2; }
.fl2 { stop-color: #7489a5; }
.fr1 { stop-color: #6f84a0; }
.fr2 { stop-color: #647a96; }
.m1 { fill: #4f8a47; }
.m2 { fill: #69a35b; }
.m3 { fill: #84b86f; }
.vein { stroke: #1f3a1a; }
.stem { stroke: #4f5a2a; }
.au1 { fill: #6a9a5c; }
.au2 { fill: #5a8a50; }
.au3 { fill: #4f7f4a; }
.tr { fill: #3f6046; }
`,
    dark: `
.cg1, .cg2, .cg3 { stop-color: #8a97ae; }
.m1 { fill: #2f5a2b; }
.m2 { fill: #3f6b36; }
.m3 { fill: #4f7a42; }
.au1 { fill: #2f4a2c; }
.au2 { fill: #375533; }
.au3 { fill: #2a4026; }
.tr { fill: #0f1a24; }
`,
  },
  winter: {
    light: `
.s1 { stop-color: #d0dcea; }
.s2 { stop-color: #edf1f5; }
.s3 { stop-color: #eef1f5; }
.s4 { stop-color: #e8edf2; }
.cg1, .cg2, .cg3 { stop-color: #ffffff; }
.au1 { fill: #e9eef4; }
.au2 { fill: #d7e0ea; }
.au3 { fill: #c8d3df; }
.tr { fill: #6f7f90; }
`,
    dark: `
.s3 { stop-color: #232f48; }
.cg1, .cg2, .cg3 { stop-color: #8a97ae; }
.au1 { fill: #b9c6d6; }
.au2 { fill: #a7b5c7; }
.au3 { fill: #96a6ba; }
.tr { fill: #111c31; }
`,
  },
}

const MOTION = `
.posl { transform-box: view-box; transform-origin: 0px 0px; }
.posr { transform-box: view-box; transform-origin: 1600px 0px; }
@media (max-aspect-ratio: 1/1) {
  .posl { transform: translate(300px, 0) scale(0.75); }
  .posr { transform: translate(-300px, 0) scale(0.75); }
}
@media (max-aspect-ratio: 4/5) {
  .posl { transform: translate(400px, 0) scale(0.6); }
  .posr { transform: translate(-400px, 0) scale(0.6); }
}
@media (max-aspect-ratio: 3/5) {
  .posl { transform: translate(570px, 0) scale(0.5); }
  .posr { transform: translate(-570px, 0) scale(0.5); }
}
.swl { transform-box: view-box; transform-origin: 0px 40px; animation: sway 7s ease-in-out infinite; }
.swr2 { transform-box: view-box; transform-origin: 1600px 40px; animation: sway 8s ease-in-out -3s infinite; }
.cloud { animation: float 46s ease-in-out infinite alternate; }
.cloud2 { animation: float 60s ease-in-out -20s infinite alternate; }
.shim { animation: shimmer 24s linear infinite; }
.swim1 { animation: swim 30s ease-in-out infinite alternate; }
.swim2 { animation: swim 36s ease-in-out -9s infinite alternate; }
.swim3 { animation: swim 42s ease-in-out -20s infinite alternate; }
.bob { animation: bob 5s ease-in-out infinite alternate; }
.ring { transform-box: fill-box; transform-origin: center; animation: ring 8s ease-out infinite; }
.r2 { animation-delay: -4s; }
.flock { animation: flock 80s linear infinite; }
.w1, .w2, .w3 { transform-box: fill-box; transform-origin: center; }
.w1 { animation: flap 1.1s ease-in-out infinite alternate; }
.w2 { animation: flap 1.3s ease-in-out -0.4s infinite alternate; }
.w3 { animation: flap 1.2s ease-in-out -0.8s infinite alternate; }
.dr0 { animation: drift 4.5s ease-in-out infinite alternate; }
.dr1 { animation: drift 5.5s ease-in-out -2s infinite alternate; }
.dr2 { animation: drift 6.5s ease-in-out -4s infinite alternate; }
@keyframes sway {
  0%, 100% { transform: rotate(-1.2deg); }
  50% { transform: rotate(1.2deg); }
}
@keyframes float {
  from { transform: translateX(-26px); }
  to { transform: translateX(26px); }
}
@keyframes shimmer {
  from { transform: translateX(-60px); }
  to { transform: translateX(60px); }
}
@keyframes swim {
  from { transform: translateX(-28px); }
  to { transform: translateX(28px); }
}
@keyframes bob {
  from { transform: translateY(0px); }
  to { transform: translateY(1.5px); }
}
@keyframes ring {
  0% { transform: scale(0.6); opacity: 0.5; }
  100% { transform: scale(1.7); opacity: 0; }
}
@keyframes flock {
  from { transform: translateX(0px); }
  to { transform: translateX(-1900px); }
}
@keyframes flap {
  from { transform: scaleY(1); }
  to { transform: scaleY(0.3); }
}
@keyframes fall {
  from { transform: translateY(0px); }
  to { transform: translateY(1120px); }
}
@keyframes drift {
  from { transform: translateX(-16px) rotate(-25deg); }
  to { transform: translateX(16px) rotate(25deg); }
}
`

const buildScene = (season: Season, light = false) => {
  const snow = SNOW_DEF[season]
  const css = SEASON_CSS[season]
  const falling = fallers(season)
  const winter = season === 'winter'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
<defs>
${LEAF_DEFS}
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop class="s1" offset="0"/>
<stop class="s2" offset="0.55"/>
<stop class="s3" offset="0.7"/>
<stop class="s4" offset="1"/>
</linearGradient>
<linearGradient id="faceL" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="700">
<stop class="fl1" offset="0"/>
<stop class="fl2" offset="1"/>
</linearGradient>
<linearGradient id="faceR" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="700">
<stop class="fr1" offset="0"/>
<stop class="fr2" offset="1"/>
</linearGradient>
<linearGradient id="snowg" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="600">
<stop class="sn1" offset="0"/>
<stop class="sn2" offset="1"/>
</linearGradient>
<linearGradient id="snowshg" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="600">
<stop class="ss1" offset="0"/>
<stop class="ss2" offset="1"/>
</linearGradient>
<linearGradient id="haze" gradientUnits="userSpaceOnUse" x1="0" y1="610" x2="0" y2="716">
<stop class="hz1" offset="0"/>
<stop class="hz2" offset="1"/>
</linearGradient>
<linearGradient id="lakeg" gradientUnits="userSpaceOnUse" x1="0" y1="716" x2="0" y2="1000">
<stop class="lk1" offset="0"/>
<stop class="lk2" offset="1"/>
</linearGradient>
<radialGradient id="cg">
<stop class="c1" offset="0"/>
<stop class="c2" offset="0.6"/>
<stop class="c3" offset="1"/>
</radialGradient>
<radialGradient id="cgold">
<stop class="cg1" offset="0"/>
<stop class="cg2" offset="0.65"/>
<stop class="cg3" offset="1"/>
</radialGradient>
<clipPath id="mountclip">
<path d="${MOUNTAIN}"/>
</clipPath>
<clipPath id="snowclip">
<path d="${snow.path}"/>
</clipPath>
<clipPath id="lakeclip">
<rect x="0" y="716" width="1600" height="284"/>
</clipPath>
</defs>
<style>
${BASE_LIGHT}${css.light}${MOTION}${falling.css}
@media (prefers-color-scheme: dark) {
${BASE_DARK}${css.dark}
}
</style>
<rect width="1600" height="1000" fill="url(#sky)"/>
${BIRDS}
<g transform="translate(-200 0)">
<path d="${MOUNTAIN}" fill="url(#faceL)"/>
<path d="${SHADOW}" fill="url(#faceR)"/>
<g clip-path="url(#mountclip)">
<g transform="${snow.transform}">
<path d="${snow.path}" fill="url(#snowg)"/>
<g clip-path="url(#snowclip)">
<path d="M1000 332 L1400 332 L1400 760 L1080 760 Z" fill="url(#snowshg)"/>
<path class="ridge" d="M992 345 L930 470"/>
<path class="ridge" d="M1000 350 L1004 560"/>
<path class="ridge" d="M1012 345 L1072 478"/>
<path class="ridge" d="M985 360 L868 530"/>
<path class="ridge" d="M1018 360 L1150 560"/>
</g>
</g>
</g>
</g>
<rect x="0" y="610" width="1600" height="110" fill="url(#haze)"/>
${light ? "<g>" : "<g class=\"cloud\">"}
<ellipse cx="560" cy="575" rx="260" ry="46" fill="url(#cg)"/>
<ellipse cx="700" cy="556" rx="200" ry="40" fill="url(#cgold)"/>
<ellipse cx="820" cy="580" rx="220" ry="42" fill="url(#cg)"/>
</g>
${light ? "<g>" : "<g class=\"cloud2\">"}
<ellipse cx="1180" cy="612" rx="240" ry="36" fill="url(#cg)"/>
</g>
<path class="hf" d="M0 690 Q160 650 330 672 T700 668 T1060 674 T1400 664 T1600 676 L1600 716 L0 716 Z"/>
<path class="hn" d="M0 704 Q220 680 460 696 T940 692 T1360 698 T1600 694 L1600 716 L0 716 Z"/>
<path class="tr" d="${TREES}"/>
${CROWNS}
<rect x="0" y="716" width="1600" height="284" fill="url(#lakeg)"/>
<g clip-path="url(#lakeclip)">
<g class="refl" transform="matrix(1 0 0 -0.6 -200 1136)">
<path d="${MOUNTAIN}" fill="url(#faceL)"/>
<path d="${SHADOW}" fill="url(#faceR)"/>
<g clip-path="url(#mountclip)">
<g transform="${snow.transform}">
<path d="${snow.path}" fill="url(#snowg)"/>
</g>
</g>
</g>
</g>
<g class="shim">
<rect class="sh" x="520" y="760" width="220" height="3" rx="1.5"/>
<rect class="sh" x="900" y="800" width="300" height="3" rx="1.5"/>
<rect class="sh" x="300" y="850" width="180" height="3" rx="1.5"/>
<rect class="sh" x="1100" y="890" width="240" height="3" rx="1.5"/>
</g>
${SWANS}
${falling.svg}
<g class="posl"><g${light ? "" : " class=\"swl\""}>
${BRANCH_LEFT}${winter ? SNOWLINE_LEFT : ''}
${decorate(season, LEFT)}
</g></g>
<g class="posr"><g${light ? "" : " class=\"swr2\""}>
${BRANCH_RIGHT}${winter ? SNOWLINE_RIGHT : ''}
${decorate(season, RIGHT)}
</g></g>
</svg>`
}

const SCENES = new Map<Season, string>()
const sceneFor = (season: Season) => {
  let scene = SCENES.get(season)
  if (scene === undefined) {
    scene = buildScene(season)
    SCENES.set(season, scene)
  }
  return scene
}

// The Fuji garden panel and its bursts.
const PANE = 'fuji-garden'

// The latest burst on the scene and in the panel. Change a shape tag when its fields
// change, so a value stored by an earlier version is set aside.
const burst = atom({ plugin: 'fuji-serenity', key: 'burst' } as const, null as Burst | null, { shape: 'burst-1' })
const garden = atom({ plugin: 'fuji-serenity', key: 'garden' } as const, null as GardenBurst | null, {
  shape: 'garden-1',
})

// The motion test: /fuji-motion-test cycles off -> C -> D -> E -> off.
// C: the full Fuji scene as one drawing. D: the same with branches and clouds held still.
// E: the simple moving sun inside the two-layer setup the theme normally uses.
const motionTest = atom({ plugin: 'fuji-serenity', key: 'motionTest' } as const, 0, { shape: 'motion-test-2' })

// One big, slow, obvious motion: a sun gliding across the sky and a square turning. If
// this doesn't move, the app is holding all background animation still.
const MOTION_TEST =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">' +
  '<style>' +
  '.sun { animation: glide 6s ease-in-out infinite alternate; }' +
  '.box { transform-box: fill-box; transform-origin: center; animation: turn 8s linear infinite; }' +
  '@keyframes glide { from { transform: translateX(0px); } to { transform: translateX(1000px); } }' +
  '@keyframes turn { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }' +
  '</style>' +
  '<rect width="1600" height="1000" fill="#dbe7f3"/>' +
  '<circle class="sun" cx="300" cy="300" r="90" fill="#f2a65a"/>' +
  '<rect class="box" x="740" y="620" width="120" height="120" rx="12" fill="#3f6fa3"/>' +
  '</svg>'

let openedGarden = false

// Taps draw on their own see-through layer over the scene. The scene's own drawing never
// changes when you tap, so its slow motion carries on undisturbed; only this layer is
// redrawn. A burst sits exactly where the tap landed, whatever the shape of the screen.
const tapLayer = (last: Burst | null) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">' +
  (last === null ? '' : burstMarkup(last.id, last.x, last.y, 'surprise')) +
  '</svg>'

const gardenPicture = (last: GardenBurst | null) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200">' +
  GARDEN_SCENE +
  (last === null ? '' : burstMarkup(last.id, 0.5, 0.42, last.kind, 70)) +
  '</svg>'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'fuji-garden',
      description: 'Open the Fuji garden panel: press a button for a burst of sakura, sushi or kimono',
    })
    await $.command.register({
      name: 'fuji-motion-test',
      description: 'Find out why the background holds still: cycles tests C, D and E, then back to Fuji',
    })

    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    let season: Season = 'autumn'
    try {
      season = seasonOf(new Date(await $.clock.now()).getMonth())
    } catch (error) {
      $.ui.log(`fuji-serenity: could not read the date, showing autumn (${String(error)})`)
    }

    let set
    try {
      set = await $.theme.set(lookFor(season))
    } catch (error) {
      // An app that can't take message styles still gets the scene and colours.
      $.ui.log(`fuji-serenity: glass replies not applied (${String(error)})`)
      set = await $.theme.set(lookFor(season, false))
    }

    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }

    return next(e)
  })

  on('command.run', { command: 'fuji-garden' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Fuji garden' })

    return { text: 'Fuji garden opened. Press a button for a burst.' }
  })

  on('command.run', { command: 'fuji-motion-test' }, async $ => {
    let mode = 0
    await update($, motionTest, current => {
      mode = (current + 1) % 4
      return mode
    })
    const text = [
      'Motion test off: back to Fuji.',
      'Test C (full Fuji, one drawing): do the swans bob, birds fly, leaves fall and branches sway? Run /fuji-motion-test again for test D.',
      'Test D (Fuji with branches and clouds still): do the swans bob, birds fly and leaves fall? Run /fuji-motion-test again for test E.',
      'Test E (the sun in two layers): does the sun glide and the square turn? Run /fuji-motion-test again to return to Fuji.',
    ][mode]

    return { text: text ?? 'Motion test changed.' }
  })

  // A click or tap on the Fuji scene pops a burst of Japanese treats where it landed.
  on('ui.pointer', async ($, e, next) => {
    if (SEASONS.some(s => e.scene === `fuji-${s}`)) {
      const now = await $.clock.now()
      await update($, burst, () => ({ id: now, x: e.x, y: e.y }))
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    const named = SEASONS.find(s => e.props.scene === `fuji-${s}`)

    if (named === undefined) {
      return next(e)
    }

    // The motion test draws one of three test backgrounds in place of the usual one.
    const test = await read($, motionTest)
    if (test === 1 || test === 2) {
      const { Svg } = $.ui.resolve(e)
      const scene = test === 1 ? sceneFor(named) : buildScene(named, true)

      return <Svg source={scene} alt={`Motion test: Fuji in ${named}`} isInteractive />
    }
    if (test === 3) {
      const { Box, Svg } = $.ui.resolve(e)

      return (
        <Box key="fuji" position="relative" width="100%" height="100%">
          <Box key="scene" width="100%" height="100%">
            <Svg source={MOTION_TEST} alt="Motion test: a sun gliding and a square turning" isInteractive />
          </Box>
          <Box key="taps" position="absolute" top={0} left={0} width="100%" height="100%">
            <Svg source={tapLayer(null)} alt="Empty tap layer" isInteractive />
          </Box>
        </Box>
      )
    }

    // Where the app docks panels beside the chat (desktop), open the garden once on its
    // own. The phone app doesn't dock panels, so there it opens only with /fuji-garden.
    if (!openedGarden && e.viewport?.isFullscreen === true) {
      openedGarden = true
      void $.ui.open({ id: PANE, title: 'Fuji garden' })
    }

    const last = await read($, burst)
    const { Box, Svg } = $.ui.resolve(e)

    // Two layers: the scene underneath, kept the same on every redraw, and the tap layer
    // laid over it. The tap layer is always there (empty until a tap) so the scene's place
    // in the drawing never changes.
    return (
      <Box key="fuji" position="relative" width="100%" height="100%">
        <Box key="scene" width="100%" height="100%">
          <Svg source={sceneFor(named)} alt={`Mount Fuji in ${named} above a still lake with swans`} isInteractive />
        </Box>
        <Box key="taps" position="absolute" top={0} left={0} width="100%" height="100%">
          <Svg source={tapLayer(last)} alt="Bursts of sakura, sushi and kimono where you tapped" isInteractive />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const last = await read($, garden)

    // A press on one of the buttons pops a burst of that kind in the panel's picture.
    const pop = (kind: GardenKind) => async () => {
      const now = await $.clock.now()
      await update($, garden, () => ({ id: now, kind }))
    }

    // The picture can only be drawn in the desktop and phone apps; elsewhere the panel
    // shows the buttons and words alone.
    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Box, Button, Svg, Text } = $.ui.resolve(e)

      return (
        <Box flexDirection="column">
          <Text bold>Fuji garden</Text>
          <Svg source={gardenPicture(last)} alt="A little Mount Fuji by a lake" width={300} height={200} isInteractive />
          <Box flexDirection="row">
            <Button key="sakura" label="Sakura" onPress={pop('sakura')} />
            <Button key="sushi" label="Sushi" onPress={pop('sushi')} />
            <Button key="kimono" label="Kimono" onPress={pop('kimono')} />
            <Button key="surprise" label="Surprise me" variant="primary" onPress={pop('surprise')} />
          </Box>
          <Text dimColor>Tip: tap the Fuji scene behind the chat for a burst too.</Text>
        </Box>
      )
    }

    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        <Text bold>Fuji garden</Text>
        <Text dimColor>Open this panel in the Claude desktop or phone app to see the bursts.</Text>
        <Box flexDirection="row">
          <Button key="sakura" label="Sakura" onPress={pop('sakura')} />
          <Button key="sushi" label="Sushi" onPress={pop('sushi')} />
          <Button key="kimono" label="Kimono" onPress={pop('kimono')} />
          <Button key="surprise" label="Surprise me" variant="primary" onPress={pop('surprise')} />
        </Box>
      </Box>
    )
  })
}

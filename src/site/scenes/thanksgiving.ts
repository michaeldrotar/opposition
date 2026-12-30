import { randoms } from '../../core/sim'
import { ball, chance, clamp, ease, glow, lerp, shade, sprite, stars, TAU, trail, type G, type Scene, type View } from '../scenes'

/* Harvest: a round table, laid like a small planet, turns below the sky. Fruit ripens on vines above it, and the ball takes it along around the table. */

/** A point as seen from the middle of the table: how far around, with 0 at the top, and how far out. */
type Polar = [angle: number, far: number]
interface Table { x: number; y: number; r: number; band: number; low: number; high: number; end: number; long: number }
function tableOf({ w, h, tall, box }: View): Table {
  const r = tall ? w * 1.02 : Math.max(w * 0.76, h)
  const band = tall ? 66 : clamp(h * 0.145, 84, 140)
  const top = Math.max(box('.sign').y - band * 1.13, tall ? 190 : 200)
  const low = r + (tall ? 12 : 22)
  const high = r + top - (tall ? 82 : 96)
  return { x: w / 2, y: top + r, r, band, low, high, end: Math.asin(Math.min(0.95, (w / 2 - (tall ? 26 : 50)) / ((low + high) / 2))), long: clamp((high - low) * 0.42, tall ? 44 : 56, 130) }
}
const at = ({ x, y }: Table, [angle, far]: Polar): [number, number] => [x + Math.sin(angle) * far, y - Math.cos(angle) * far]

/* What is on the table, all of it seen from above and drawn around 0 0. */

const disc = (g: G, x: number, y: number, r: number, color: string | CanvasGradient, tall = r) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, r, tall, 0, 0, TAU); g.fill() }
/** Round and lit from the top left. */
const round = (g: G, x: number, y: number, r: number, light: string, dark: string, tall = r) => {
  const skin = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.05)
  skin.addColorStop(0, light)
  skin.addColorStop(1, dark)
  disc(g, x, y, r, skin, tall)
}
const ring = (g: G, r: number, wide: number, color: string) => { g.strokeStyle = color; g.lineWidth = wide; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke() }
function leaf(g: G, x: number, y: number, long: number, turn: number, color: string, flat = 1) {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.scale(1, flat)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(-long * 0.5, 0)
  g.bezierCurveTo(-long * 0.2, -long * 0.42, long * 0.22, -long * 0.3, long * 0.55, 0)
  g.bezierCurveTo(long * 0.22, long * 0.3, -long * 0.2, long * 0.42, -long * 0.5, 0)
  g.fill()
  g.strokeStyle = 'rgba(70, 20, 10, .45)'
  g.lineWidth = long * 0.035
  g.beginPath()
  g.moveTo(-long * 0.72, 0)
  g.lineTo(long * 0.4, 0)
  for (const k of [-0.22, 0, 0.2]) for (const side of [-1, 1]) { g.moveTo(long * k, 0); g.lineTo(long * (k + 0.16), side * long * 0.17) }
  g.stroke()
  g.restore()
}
const FALL = ['#c8452b', '#e0862e', '#8e2336', '#dba63a', '#7d8a3c']
/** A plate with a coloured rim. */
function plate(g: G, light: string, dark: string, line: string) {
  round(g, 0, 0, 1, light, dark)
  ring(g, 0.94, 0.035, line)
  round(g, 0, 0, 0.7, dark, light)
  ring(g, 0.7, 0.02, 'rgba(60, 20, 10, .22)')
}
const DISHES: ((g: G) => void)[] = [
  // A pie with a lattice.
  (g) => {
    round(g, 0, 0, 1, '#e8dcc6', '#a8937a')
    for (let i = 0; i < 26; i++) round(g, Math.cos((i / 26) * TAU) * 0.82, Math.sin((i / 26) * TAU) * 0.82, 0.13, '#ffdc94', '#c47a2c')
    round(g, 0, 0, 0.77, '#a3203f', '#5e0c25')
    g.save()
    g.beginPath()
    g.arc(0, 0, 0.77, 0, TAU)
    g.clip()
    for (const turn of [0.78, 2.35]) {
      g.save()
      g.rotate(turn)
      for (let i = -2; i <= 2; i++) {
        g.fillStyle = 'rgba(50, 5, 15, .45)'
        g.fillRect(-1, i * 0.3 - 0.055, 2, 0.17)
        const strip = g.createLinearGradient(0, i * 0.3 - 0.08, 0, i * 0.3 + 0.08)
        strip.addColorStop(0, '#ffe0a0')
        strip.addColorStop(1, '#d08a3a')
        g.fillStyle = strip
        g.fillRect(-1, i * 0.3 - 0.075, 2, 0.15)
      }
      g.restore()
    }
    g.restore()
  },
  // A place for one more, with a leaf on the plate.
  (g) => {
    plate(g, '#fffdf6', '#d9cbb4', '#c9973c')
    leaf(g, 0.02, 0, 0.95, -0.7, '#c8452b')
  },
  // Cranberries.
  (g) => {
    round(g, 0, 0, 0.92, '#3f8a86', '#123f45')
    disc(g, 0, 0, 0.76, '#3a0714')
    const dice = randoms(4)
    for (let i = 0; i < 90; i++) { const [a, r] = [dice() * TAU, Math.sqrt(dice()) * 0.64]; round(g, Math.cos(a) * r, Math.sin(a) * r, 0.115, i % 3 ? '#ff5a6a' : '#ff8b7d', i % 3 ? '#8e0f2a' : '#a81f2c') }
  },
  // Soup, with bands and a storm like Jupiter’s.
  (g) => {
    round(g, 0, 0, 1, '#fff8ea', '#cdb692')
    round(g, 0, 0, 0.8, '#ffc65c', '#d9822a')
    g.save()
    g.beginPath()
    g.arc(0, 0, 0.8, 0, TAU)
    g.clip()
    for (const [y, wide, color] of [[-0.52, 0.1, '#fff0c8'], [-0.27, 0.14, '#c8671f'], [-0.02, 0.11, '#fff0c8'], [0.27, 0.16, '#c8671f'], [0.55, 0.1, '#fff0c8']] as const) {
      g.strokeStyle = color
      g.globalAlpha = 0.75
      g.lineWidth = wide
      g.beginPath()
      for (let i = 0; i <= 30; i++) { const x = -0.85 + (i / 30) * 1.7; g.lineTo(x, y + 0.035 * Math.sin(x * 9 + y * 20)) }
      g.stroke()
    }
    g.globalAlpha = 1
    disc(g, 0.3, 0.27, 0.19, '#fff0c8', 0.12)
    disc(g, 0.3, 0.27, 0.14, '#b52d2d', 0.08)
    g.restore()
    leaf(g, -0.28, -0.3, 0.3, 0.5, '#7d8a3c')
  },
  // A gourd from above, green and cream.
  (g) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      round(g, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.36, i % 2 ? '#fff3d0' : '#6f9a5c', i % 2 ? '#c9ae72' : '#264d38')
    }
    round(g, 0, 0, 0.32, '#5a8050', '#1f4331')
    g.strokeStyle = '#6b4a22'
    g.lineWidth = 0.13
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(0.14, -0.1, 0.12, -0.32)
    g.stroke()
  },
  // Corn in every colour.
  (g) => {
    plate(g, '#fbe9ec', '#caa0a6', '#8e2336')
    const dice = randoms(8)
    for (const [y, turn] of [[-0.3, 0.12], [0.02, -0.08], [0.34, 0.1]]) {
      g.save()
      g.translate(0, y)
      g.rotate(turn - 0.35)
      for (const side of [-1, 1]) leaf(g, -0.62, side * 0.07, 0.6, Math.PI + side * 0.3, '#a9a860')
      round(g, 0.04, 0, 0.62, '#e2b04c', '#8a5a1c', 0.16)
      for (let i = 0; i < 17; i++) for (let j = -2; j <= 2; j++) {
        const x = -0.5 + i * 0.066
        const thin = Math.sqrt(Math.max(0, 1 - ((x - 0.04) / 0.62) ** 2))
        const [light, dark] = [['#fff0ae', '#dba02e'], ['#ffcf5c', '#c27a18'], ['#c94a5a', '#5e0f22'], ['#6d6fa8', '#262a5c']][Math.floor(dice() ** 1.5 * 4)]
        round(g, x, j * 0.06 * thin, 0.038, light, dark)
      }
      g.restore()
    }
  },
  // A loaf, as pale and round as a moon.
  (g) => {
    round(g, 0, 0, 0.98, '#b98a58', '#6d4423')
    for (const r of [0.9, 0.78]) ring(g, r, 0.012, 'rgba(60, 30, 10, .35)')
    round(g, 0, 0, 0.72, '#ffe6b4', '#b06a2a')
    g.lineCap = 'round'
    for (const [color, wide] of [['#8f4f1d', 0.12], ['#fff3d8', 0.07]] as const) {
      g.strokeStyle = color
      g.lineWidth = wide
      g.beginPath()
      for (const a of [0.5, 2.07]) { g.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.5); g.lineTo(-Math.cos(a) * 0.5, -Math.sin(a) * 0.5) }
      g.stroke()
    }
    const dice = randoms(6)
    g.fillStyle = '#fffaf0'
    for (let i = 0; i < 90; i++) { const [a, r] = [dice() * TAU, Math.sqrt(dice()) * 0.62]; g.globalAlpha = 0.6; g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 0.018, 0.018) }
    g.globalAlpha = 1
  },
  // Pears and grapes on a board.
  (g) => {
    plate(g, '#e3eee8', '#9db8b0', '#1f5a5c')
    const dice = randoms(15)
    for (let i = 0; i < 24; i++) { const k = i / 24; round(g, 0.08 + (dice() - 0.5) * 0.62 * (1 - k * 0.8), 0.1 + k * 0.5, 0.115, '#a56bc4', '#3d1552') }
    for (const [x, y, turn] of [[-0.28, -0.14, -0.5], [0.24, -0.28, 0.45]]) {
      g.save()
      g.translate(x, y)
      g.rotate(turn)
      round(g, 0, 0.12, 0.27, '#f3e67a', '#9a9a2a')
      round(g, 0, -0.17, 0.17, '#f3e67a', '#a8a232')
      g.strokeStyle = '#6b4a22'
      g.lineWidth = 0.045
      g.beginPath()
      g.moveTo(0, -0.3)
      g.lineTo(0.05, -0.46)
      g.stroke()
      g.restore()
    }
  },
]
/** Between two dishes: a candle, leaves, wheat or cranberries. */
const BESIDE: ((g: G) => void)[] = [
  (g) => {
    for (let i = 0; i < 7; i++) leaf(g, Math.cos(i * 0.9) * 0.62, Math.sin(i * 0.9) * 0.62, 0.72, i * 0.9 + 0.3, FALL[i % 5])
    round(g, 0, 0, 0.42, '#fffbee', '#d8bd8c')
    round(g, 0, 0, 0.2, '#fff2b8', '#ffb84a')
  },
  (g) => {
    g.lineCap = 'round'
    for (let i = -2; i <= 2; i++) {
      g.save()
      g.rotate(i * 0.2)
      g.strokeStyle = '#c1913a'
      g.lineWidth = 0.05
      g.beginPath()
      g.moveTo(0, 1.1)
      g.lineTo(0, -0.5)
      g.stroke()
      for (let j = 0; j < 7; j++) for (const side of [-1, 1]) leaf(g, side * 0.09, -0.25 - j * 0.13, 0.24, -Math.PI / 2 + side * 0.4, j % 2 ? '#e9bd58' : '#d29c36')
      g.restore()
    }
    g.fillStyle = '#8e2336'
    g.fillRect(-0.22, 0.42, 0.44, 0.13)
  },
  (g) => {
    leaf(g, -0.35, 0.1, 1.05, 2.6, FALL[0])
    leaf(g, 0.35, 0.25, 0.95, 0.6, FALL[3])
    leaf(g, 0.02, -0.4, 0.9, -1.5, FALL[4])
    for (const [x, y] of [[-0.1, 0.05], [0.14, 0.12], [0.04, -0.12]]) round(g, x, y, 0.15, '#ff5a6a', '#8e0f2a')
  },
]
/** One of these with its shadow, `r` pixels large, turned so that its top points away from the middle of the table. */
function put(g: G, table: Table, name: string, draw: (g: G) => void, where: Polar, r: number) {
  const size = Math.ceil(r * 5)
  const picture = sprite(`${name} ${Math.round(r)}`, size, size, (s) => {
    s.translate(size / 2, size / 2)
    s.scale(size / 2.5, size / 2.5)
    draw(s)
  })
  const [x, y] = at(table, where)
  glow(g, x + r * 0.12, y + r * 0.2, r * 1.75, '#5a2410', 0.75)
  g.save()
  g.translate(x, y)
  g.rotate(where[0])
  g.drawImage(picture, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5)
  g.restore()
}

/* What grows above it. */

/** The colours of the fruit in a match: apple, pear, plum, cranberries and gourd. */
const SKINS = [['#ff7a62', '#a3141c'], ['#f2f08a', '#8f9a22'], ['#c795ff', '#4d1c8c'], ['#ff7d92', '#a00d35'], ['#ffd98a', '#d0751c']] as const
function fruit(g: G, x: number, y: number, r: number, kind: number, ripe = 1, a = 1) {
  if (r < 0.5 || a <= 0) return
  const make = (name: string, light: string, dark: string) => sprite(`${name} ${kind}`, 160, 160, (s) => {
    s.translate(80, 86)
    s.scale(38, 38)
    const orbit = (from: number) => { s.strokeStyle = '#ffe9b4'; s.lineWidth = 0.13; s.beginPath(); s.ellipse(0, 0, 1.75, 0.48, -0.34, from, from + Math.PI); s.stroke() }
    if (kind === 2) orbit(Math.PI)
    if (kind === 1) { round(s, 0, -0.5, 0.58, light, dark); round(s, 0, 0.3, 0.88, light, dark) }
    else if (kind === 3) for (const [dx, dy] of [[-0.55, 0.3], [0.55, 0.3], [0, -0.4]]) round(s, dx, dy, 0.6, light, dark)
    else round(s, 0, 0, 1, light, dark)
    if (kind === 4) for (const [dy, wide] of [[-0.42, 0.7], [0, 0.88], [0.42, 0.74]]) { s.strokeStyle = 'rgba(130, 50, 10, .6)'; s.lineWidth = 0.1; s.beginPath(); s.moveTo(-wide, dy); s.quadraticCurveTo(0, dy + 0.12, wide, dy); s.stroke() }
    if (kind === 2) orbit(0)
    disc(s, -0.35, kind === 1 ? -0.05 : -0.38, 0.16, 'rgba(255, 255, 255, .8)')
    s.strokeStyle = '#8fae4a'
    s.lineWidth = 0.13
    s.lineCap = 'round'
    s.beginPath()
    s.moveTo(0, -0.95)
    s.lineTo(0.12, -1.4)
    s.stroke()
    leaf(s, 0.5, -1.35, 0.75, -0.3, '#a5c955')
  })
  const [light, dark] = SKINS[kind]
  const s = r * (160 / 38)
  g.globalAlpha = ripe < 1 ? a : 0
  g.drawImage(make('green', '#b9cc6a', '#3f6a2c'), x - s / 2, y - s * (86 / 160), s, s)
  g.globalAlpha = a * ripe
  g.drawImage(make('ripe', light, dark), x - s / 2, y - s * (86 / 160), s, s)
  g.globalAlpha = 1
}

/* The rally: seven shots, a few of them through fruit. The last one wins all of it, and it starts again. */

const BEAT = 1.3
const SHOTS = 7
const END = 2.3
const ROUND = SHOTS * BEAT + END
/** The shots that go through a fruit, and how far along the way it is. */
const PICKS = [[1, 0.34], [2, 0.32], [4, 0.76], [5, 0.48]] as const
/** Where hit number `i` of a round is, across the court from -1 to 1. */
const spot = (n: number, i: number) => (chance(n * 31 + i * 7 + 2) * 2 - 1) * 0.72
function flight(n: number, t: number) {
  const i = Math.floor(clamp(t / BEAT, 0, SHOTS - 0.0001))
  const k = Math.min(1.12, t / BEAT - i)
  const bend = (chance(n * 13 + i) - 0.5) * 0.9
  return { u: i % 2 ? 1 - k : k, v: lerp(spot(n, i), spot(n, i + 1), k) + bend * Math.sin(Math.min(1, k) * Math.PI) }
}
/** Each paddle goes from one of its hits to the next. The last ball gets past the other one. */
function stand(n: number, side: 0 | 1, t: number) {
  const last = side ? SHOTS : SHOTS - 1
  const aim = (i: number) => (i > last ? spot(n + 1, side) : i === SHOTS ? (spot(n, i) > 0 ? -0.62 : 0.62) : i < 0 ? spot(n, side) : spot(n, i))
  const from = Math.floor((t / BEAT - side) / 2) * 2 + side
  return lerp(aim(Math.min(from, last + 2)), aim(Math.min(from + 2, last + 2)), ease(clamp(((t / BEAT - from) / 2 - 0.3) / 0.62)))
}

/** From the top wall, -1, to the lower one. */
const place = (table: Table, u: number, v: number): Polar => [lerp(-table.end, table.end, u), lerp(table.high, table.low, (v + 1) / 2)]
function bat(g: G, table: Table, u: number, v: number, color: string, lit: number) {
  const { long } = table
  const [x, y] = at(table, place(table, u, clamp(v, -0.6, 0.6)))
  g.save()
  g.translate(x, y)
  g.rotate(place(table, u, 0)[0])
  g.globalCompositeOperation = 'lighter'
  for (const k of [-0.36, -0.12, 0.12, 0.36]) glow(g, 0, k * long, long * (0.42 + 0.2 * lit), color, 0.5 + 0.5 * lit)
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#fffaf2'
  g.beginPath()
  g.roundRect(-long * 0.065, -long / 2, long * 0.13, long, long * 0.065)
  g.fill()
  g.restore()
}

export const thanksgiving: Scene = {
  still: 427.4,
  back(g, v) {
    const { w, h, tall } = v
    const table = tableOf(v)
    const { x, y, r } = table
    // The evening is brightest where the table is.
    const air = g.createRadialGradient(x, y, r, x, y, r + Math.max(420, h * 0.62))
    for (const [k, color] of [[0, '#ffe3a1'], [0.05, '#f2bd70'], [0.16, '#b98a68'], [0.32, '#4f7470'], [0.58, '#174650'], [1, '#08222c']] as const) air.addColorStop(k, color)
    g.fillStyle = air
    g.fillRect(0, 0, w, h)
    stars(g, { ...v, h: h * 0.42 }, tall ? 60 : 170, '#fff6dc', 9)
    // Wood, and the cloth on it.
    round(g, x, y, r, '#c98a4c', '#6b3517')
    const cloth = g.createRadialGradient(x, y - r * 0.6, 0, x, y, r)
    for (const [k, color] of [[0, '#fffaf0'], [0.75, '#fbefd6'], [1, '#efd3a0']] as const) cloth.addColorStop(k, color)
    disc(g, x, y, r - (tall ? 5 : 9), cloth)
    // Its weave, and what is stitched on it: orbits, with stars on them.
    g.save()
    g.beginPath()
    g.arc(x, y, r - (tall ? 5 : 9), 0, TAU)
    g.clip()
    g.strokeStyle = 'rgba(150, 100, 50, .05)'
    g.lineWidth = 1
    g.beginPath()
    for (let i = 0; i < w; i += 5) { g.moveTo(i, 0); g.lineTo(i, h) }
    for (let i = 0; i < h; i += 5) { g.moveTo(0, i); g.lineTo(w, i) }
    g.stroke()
    g.restore()
    const sewn = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 })
    const s = sewn.getContext('2d')!
    s.scale(2, 2)
    const { band } = table
    for (const [far, wide, dash, color] of [[band * 0.13, 1.5, [], '#b98234'], [band * 0.19, 3, [3, 7], '#8e2336'], [band * 1.12, 2, [9, 7], '#b98234'], [band * 1.95, 1.5, [2, 9], '#c79a5a'], [band * 3, 1.5, [2, 9], '#d5b47e'], [band * 4.1, 1.5, [2, 9], '#dfc598']] as const) {
      s.strokeStyle = color
      s.lineWidth = wide
      s.setLineDash([...dash])
      s.beginPath()
      s.arc(x, y, r - far, 0, TAU)
      s.stroke()
    }
    for (const [far, n] of [[1.95, 41], [3, 34], [4.1, 27]]) for (let i = 0; i < n; i++) {
      const [sx, sy] = at(table, [((i + chance(i + far)) / n) * TAU, r - band * far])
      const big = band * (0.05 + 0.05 * chance(i * 3 + far))
      s.fillStyle = i % 3 ? '#c79a5a' : '#b4485a'
      s.beginPath()
      for (let j = 0; j < 8; j++) s.lineTo(sx + Math.cos((j / 8) * TAU) * big * (j % 2 ? 0.34 : 1), sy + Math.sin((j / 8) * TAU) * big * (j % 2 ? 0.34 : 1))
      s.fill()
    }
    // Nothing is stitched where the words are.
    s.globalCompositeOperation = 'destination-out'
    for (const box of [v.box('.sign h2'), v.box('.words')]) shade(s, box, '#000', 1, tall ? 16 : 40)
    g.drawImage(sewn, 0, 0, w, h)
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const table = tableOf(v)
    const { r, band, long } = table
    // The table turns, as when a dish is passed on.
    const big = band * 0.375
    const each = Math.ceil((TAU * (r - band * 0.64)) / (big * 3.35) / DISHES.length) * DISHES.length
    const turned = t * 0.0105
    const edge = Math.asin(Math.min(1, w / 2 / (r - band))) + 0.12
    for (let i = 0; i < each; i++) {
      const angle = ((((i / each) * TAU + turned) % TAU) + TAU * 1.5) % TAU - Math.PI
      if (Math.abs(angle) > edge) continue
      put(g, table, `beside ${i % BESIDE.length}`, BESIDE[i % BESIDE.length], [angle + Math.PI / each, r - band * (0.64 + 0.1 * (i % 2 ? 1 : -1))], big * 0.42)
      put(g, table, `dish ${i % DISHES.length}`, DISHES[i % DISHES.length], [angle, r - band * 0.64], big)
      if (i % BESIDE.length === 0) {
        const [x, y] = at(table, [angle + Math.PI / each, r - band * 0.54])
        g.globalCompositeOperation = 'lighter'
        glow(g, x, y, big * 1.5, '#ff9a30', 0.42 + 0.06 * Math.sin(t * 3.1 + i) * Math.sin(t * 1.7 + i))
        glow(g, x, y, big * 0.3, '#fff6cf', 0.95)
        g.globalCompositeOperation = 'source-over'
      }
    }

    const n = Math.floor(t / ROUND)
    const now = t - n * ROUND
    const size = clamp((table.high - table.low) * 0.115, 8, tall ? 14 : 24)
    const on = (u: number, side: number): [number, number] => at(table, place(table, u, side))
    // Where each fruit is on the way of the ball, and from when until when it hangs there.
    const crop = PICKS.map(([shot, k], i) => { const taken = (shot + k) * BEAT; const p = flight(n, taken); return { ...p, taken, kind: (n * 3 + i * 2) % 5, from: (shot - 2.2) * BEAT } })
    // The next ones grow while the last ones are brought in.
    const vines = [...crop, ...PICKS.map(([shot, k], i) => { const taken = (shot + k) * BEAT; return { ...flight(n + 1, taken), taken: taken + ROUND, kind: ((n + 1) * 3 + i * 2) % 5, from: (shot - 2.2) * BEAT + ROUND } })]
    g.lineCap = 'round'
    for (const { u, v: across, taken, kind, from } of vines) {
      const grown = ease(clamp((now - from) / (BEAT * 1.6)))
      const left = clamp((taken + 1.4 - now) / 1.2)
      if (!grown || !left) continue
      const sway = Math.sin(t * 0.9 + u * 20) * 0.003
      // From the edge of the table up to the fruit, with a curl on the way.
      const way = Array.from({ length: 19 }, (_, i): [number, number] => {
        const k = (i / 18) * grown
        const [angle, far] = place(table, u, across)
        return at(table, [angle + sway * k + 0.028 * Math.sin(k * 7 + u * 9) * (1 - k), lerp(r - 4, far - size * 0.9, k)])
      })
      g.globalAlpha = left
      for (const [color, wide] of [['#1f4a33', 0.2], ['#a9c65a', 0.1]] as const) {
        g.strokeStyle = color
        g.lineWidth = size * wide
        g.beginPath()
        for (const p of way) g.lineTo(...p)
        g.stroke()
      }
      way.forEach(([x, y], i) => { if (i % 4 === 2 && i < 17) leaf(g, x + (i % 8 === 2 ? 1 : -1) * size * 0.5, y - size * 0.1, size * 0.95 * grown, i % 8 === 2 ? -0.5 : Math.PI + 0.5, i % 8 === 2 ? '#8fae4a' : '#6f9440') })
      g.globalAlpha = 1
      if (now >= taken) continue
      const ripe = ease(clamp((now - from - BEAT * 1.1) / (BEAT * 0.8)))
      const [x, y] = on(u, across)
      g.globalCompositeOperation = 'lighter'
      glow(g, x, y, size * 3.4, '#ffd98a', 0.55 * ripe)
      g.globalCompositeOperation = 'source-over'
      fruit(g, x, y, size * (0.35 + 0.65 * grown) * (0.75 + 0.25 * ripe), kind, ripe)
    }

    // The ball, with everything that it has gathered behind it.
    const over = SHOTS * BEAT
    const path = (s: number): [number, number] => { const p = flight(n, clamp(s, 0, over + BEAT * 0.12)); return on(p.u, p.v) }
    const flying = now < over + BEAT * 0.12
    if (flying) {
      const fresh = clamp(now * 4)
      trail(g, Array.from({ length: 30 }, (_, i) => path(now - (0.5 * (29 - i)) / 29)), long * 0.14, '#fff0b8', 0.85 * fresh)
    }
    crop.forEach(({ taken, kind }, i) => {
      if (now < taken) return
      const back = (i + 1) * (tall ? 0.115 : 0.07)
      if (now < over + 0.1 + back) {
        const [x, y] = path(Math.max(taken, now - back))
        return fruit(g, x, y, size * 0.86, kind)
      }
      // Whoever won brings it all to the table.
      const k = clamp((now - over - 0.15 - back) / 1.05)
      const [x0, y0] = path(over + BEAT * 0.12)
      const [x1, y1] = at(table, [-table.end * (0.86 - i * 0.12), r - band * 0.3])
      const e = ease(k)
      const rest = clamp((ROUND - now) / 0.35)
      fruit(g, lerp(x0, x1, e), lerp(y0, y1, e) - Math.sin(e * Math.PI) * (tall ? 60 : 130), size * (0.86 + 0.25 * e), kind, 1, k ? rest : 1)
    })
    for (const { taken, u, v: across } of crop) {
      const ago = now - taken
      if (ago < 0 || ago > 0.6) continue
      const [x, y] = on(u, across)
      g.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + u; const far = size * (1 + 4.5 * (1 - (1 - ago / 0.6) ** 2)); glow(g, x + Math.cos(a) * far, y + Math.sin(a) * far, size * 0.34, '#ffe08a', 1 - ago / 0.6) }
      g.globalCompositeOperation = 'source-over'
    }
    if (flying) ball(g, ...path(now), long * 0.072 * clamp(now * 5), '#ffe08a')

    // The reward: leaves whirl up along the way of this player’s paddle.
    for (const hit of [2, 6]) {
      const since = now - hit * BEAT + 0.35
      if (since < 0 || since > 2) continue
      const [from, to] = [stand(n, 0, hit * BEAT - 0.5), spot(n, hit)]
      for (let i = 0; i < 34; i++) {
        const k = chance(i + hit)
        const ago = since - k * 0.3
        if (ago < 0) continue
        const slow = 1 - Math.exp(-ago * 2.2)
        const [x, y] = on(-0.002, clamp(lerp(from, to, k), -0.8, 0.8))
        const turn = i * 2.4 + ago * (chance(i + 50) - 0.3) * 6
        g.globalAlpha = clamp(ago * 9) * clamp((1.6 - ago) / 0.9)
        leaf(g, x + slow * (tall ? 80 : 210) * chance(i + 9) + 6 * Math.cos(turn), y + (chance(i + 20) - 0.5) * slow * (tall ? 70 : 150) + ago * ago * 14, long * (0.15 + 0.13 * chance(i + 70)), turn, FALL[i % 4], 0.4 + 0.6 * Math.abs(Math.cos(turn * 0.8)))
      }
    }
    g.globalAlpha = 1
    const lit = (side: number) => { const i = Math.floor(now / BEAT); return i % 2 === side && i < SHOTS ? Math.exp(-(now - i * BEAT) * 5) : 0 }
    bat(g, table, 0, stand(n, 0, now), '#8fd0ff', lit(0))
    bat(g, table, 1, stand(n, 1, now), '#ff8a5c', lit(1))

    // Leaves come down everywhere but on the words.
    const words = [v.box('.sign'), v.box('.words')]
    for (let i = 0; i < (tall ? 12 : 26); i++) {
      const fall = (chance(i + 5) + t * (0.022 + 0.02 * chance(i + 30))) % 1.1
      const x = (chance(i + 99) + 0.03 * Math.sin(t * 0.7 + i)) * w
      const y = (fall - 0.05) * h
      const big = (tall ? 11 : 19) * (0.7 + 0.6 * chance(i + 12))
      if (y < 96 || words.some((b) => x > b.x - big && x < b.x + b.w + big && y > b.y - big && y < b.y + b.h + big)) continue
      const turn = t * (0.5 + chance(i)) + i
      leaf(g, x, y, big, turn, FALL[i % 4], 0.35 + 0.65 * Math.abs(Math.cos(turn * 1.3)))
    }
  },
}

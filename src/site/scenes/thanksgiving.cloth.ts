import { randoms } from '../../core/sim'
import { chance, glow, lerp, sprite, TAU, type G } from '../scenes'

/* Cloth, thread and what is sewn from them. */

export type Dot = [x: number, y: number]
export const line = (g: G, points: Dot[], close = false) => { g.beginPath(); for (const p of points) g.lineTo(...p); if (close) g.closePath() }

/** The threads that all cloth is made of, to lay over a whole picture. */
export function weave(g: G, w: number, h: number, a = 1) {
  const threads = sprite('weave', 96, 96, (s) => {
    const dice = randoms(4)
    for (let i = 0; i < 96; i += 3) for (let j = 0; j < 96; j += 3) {
      const over = (i / 3 + j / 3) % 2
      s.fillStyle = over ? '#fff' : '#000'
      s.globalAlpha = 0.045 + 0.075 * dice()
      s.fillRect(i, j, over ? 3 : 2, over ? 2 : 3)
    }
  })
  g.globalAlpha = a
  g.fillStyle = g.createPattern(threads, 'repeat')!
  g.fillRect(0, 0, w, h)
  g.globalAlpha = 1
}

/** Prints for cloth, each in one colour on nothing. */
const PRINTS: ((s: G, dice: () => number) => void)[] = [
  // Plain, with a few loose threads.
  (s, dice) => { for (let i = 0; i < 26; i++) { const [x, y] = [dice() * 60, dice() * 60]; s.fillRect(x, y, 3 + dice() * 4, 0.8) } },
  // Dots.
  (s) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { s.beginPath(); s.arc(7.5 + i * 15 + (j % 2) * 7.5, 7.5 + j * 15, 2, 0, TAU); s.fill() } },
  // Checks.
  (s) => { for (let i = 0; i < 5; i++) { s.globalAlpha = 0.5; s.fillRect(i * 12, 0, 6, 60); s.fillRect(0, i * 12, 60, 6) } },
  // Stripes.
  (s) => { for (let i = 0; i < 6; i++) s.fillRect(0, i * 10, 60, i % 2 ? 1.2 : 3.4) },
  // Seeds.
  (s, dice) => { for (let i = 0; i < 18; i++) { s.save(); s.translate((i % 5) * 12 + 5, Math.floor(i / 5) * 15 + 6); s.rotate(dice() * 3); s.beginPath(); s.ellipse(0, 0, 3.6, 1.5, 0, 0, TAU); s.fill(); s.restore() } },
  // Herringbone.
  (s) => { s.lineWidth = 1.6; for (let i = 0; i < 5; i++) for (let j = -1; j < 8; j++) { s.beginPath(); s.moveTo(i * 12, j * 8); s.lineTo(i * 12 + 6, j * 8 + 6); s.lineTo(i * 12 + 12, j * 8); s.stroke() } },
  // Little stars.
  (s) => { for (let i = 0; i < 9; i++) { const [x, y] = [10 + (i % 3) * 20, 10 + Math.floor(i / 3) * 20]; s.beginPath(); for (let k = 0; k < 8; k++) s.lineTo(x + Math.cos((k * TAU) / 8) * (k % 2 ? 1.2 : 4), y + Math.sin((k * TAU) / 8) * (k % 2 ? 1.2 : 4)); s.fill() } },
]
const patterns = new Map<string, CanvasPattern>()
export function printOf(print: number, ink: string, turn = 0, scale = 1) {
  const name = `print ${print} ${ink}`
  if (!patterns.has(name)) patterns.set(name, document.createElement('canvas').getContext('2d')!.createPattern(sprite(name, 60, 60, (s) => { s.fillStyle = s.strokeStyle = ink; PRINTS[print](s, randoms(print + 2)) }), 'repeat')!)
  const pattern = patterns.get(name)!
  pattern.setTransform(new DOMMatrix().rotate((turn * 180) / Math.PI).scale(scale))
  return pattern
}
/** A piece of cloth, with its print in `ink`. It is a little higher in the middle, as if there was wool below. */
export function cloth(g: G, points: Dot[], color: string, { ink = 'rgba(255, 255, 255, .13)', print = 0, puff = 10, turn = 0, scale = 1 } = {}) {
  line(g, points, true)
  g.fillStyle = color
  g.fill()
  g.fillStyle = printOf(print, ink, turn, scale)
  g.fill()
  g.save()
  g.clip()
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // Dark where it is sewn down, and light where it stands up.
  g.lineJoin = 'round'
  for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(10, 4, 20, .10)'; g.lineWidth = puff * (2 - i * 0.5); line(g, points, true); g.stroke() }
  const light = g.createLinearGradient(x0, y0, x0, y1)
  light.addColorStop(0, 'rgba(255, 244, 214, .13)')
  light.addColorStop(0.5, 'rgba(255, 244, 214, 0)')
  light.addColorStop(1, 'rgba(10, 0, 20, .13)')
  g.fillStyle = light
  g.fillRect(x0, y0, x1 - x0, y1 - y0)
  g.restore()
}
/** The same shape, this much smaller on every side. */
export function inset(points: Dot[], d: number): Dot[] {
  const n = points.length
  const area = points.reduce((sum, [x, y], i) => { const [u, v] = points[(i + 1) % n]; return sum + x * v - u * y }, 0)
  return points.map(([x, y], i) => {
    const [a, b] = [points[(i + n - 1) % n], points[(i + 1) % n]]
    const [ux, uy] = unit(a, [x, y]), [vx, vy] = unit([x, y], b)
    const [nx, ny] = [-(uy + vy), ux + vx]
    const m = (Math.sign(area) * d) / Math.max(0.35, (nx * nx + ny * ny) / 2)
    return [x + nx * m, y + ny * m]
  })
}
const unit = ([a, b]: Dot, [c, d]: Dot): Dot => { const l = Math.hypot(c - a, d - b) || 1; return [(c - a) / l, (d - b) / l] }

/** A running stitch. `off` says how far along it the picture begins, so that stitches stay where they are when it gets shorter at the start. */
export function stitch(g: G, points: Dot[], color: string, wide = 2, long = 9, gap = 6, { close = false, off = 0, shade = 0.35 } = {}) {
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.setLineDash([long, gap + wide])
  g.lineDashOffset = off
  const a = g.globalAlpha
  if (shade) {
    g.save()
    g.translate(wide * 0.35, wide * 0.6)
    g.globalAlpha = a * shade
    g.strokeStyle = '#0b0412'
    g.lineWidth = wide
    line(g, points, close)
    g.stroke()
    g.restore()
  }
  g.strokeStyle = color
  g.lineWidth = wide
  line(g, points, close)
  g.stroke()
  g.setLineDash([])
  g.lineDashOffset = 0
}

/** Colours of the fruit in a match, in felt: apple, pear, plum, cranberries and gourd. The last is their thread. */
const FELT = [['#d8303a', '#ff8f7e'], ['#b9c93f', '#f2f3a6'], ['#8a4bc9', '#d3a9ff'], ['#d11f56', '#ff97b0'], ['#ef9a2f', '#ffdf95']] as const
/** Around 0 0, as large as 1. */
function bodyOf(s: G, kind: number, more = 0) {
  s.beginPath()
  const orb = (x: number, y: number, rx: number, ry = rx) => { s.moveTo(x + rx + more, y); s.ellipse(x, y, rx + more, ry + more, 0, 0, TAU) }
  if (kind === 1) { s.moveTo(0.34 + more, -0.62); s.bezierCurveTo(0.42 + more, -0.1, 0.92 + more, 0.05, 0.9 + more, 0.48); s.bezierCurveTo(0.86 + more, 1.06 + more, -0.86 - more, 1.06 + more, -0.9 - more, 0.48); s.bezierCurveTo(-0.92 - more, 0.05, -0.42 - more, -0.1, -0.34 - more, -0.62); s.bezierCurveTo(-0.3, -1.02 - more, 0.3, -1.02 - more, 0.34 + more, -0.62) }
  else if (kind === 3) { orb(-0.55, 0.32, 0.55); orb(0.55, 0.32, 0.55); orb(0, -0.42, 0.55) }
  else if (kind === 4) orb(0, 0.04, 1.02, 0.88)
  else orb(0, 0, 0.96)
}
/** A fruit of felt, sewn on. `ripe`: from 0, green, to 1. */
export function fruit(g: G, x: number, y: number, r: number, kind: number, ripe = 1, a = 1, turn = 0) {
  if (r < 1 || a <= 0) return
  const make = (name: string, skin: string, thread: string) => sprite(`felt ${name} ${kind}`, 200, 200, (s) => {
    s.translate(100, 108)
    s.scale(46, 46)
    s.lineJoin = s.lineCap = 'round'
    // Its shadow, and the pale felt that it is sewn on.
    s.save()
    s.shadowColor = 'rgba(8, 2, 16, .6)'
    s.shadowBlur = 12
    s.shadowOffsetY = 7
    s.fillStyle = '#fff3d9'
    bodyOf(s, kind, 0.2)
    s.fill()
    s.restore()
    s.fillStyle = skin
    bodyOf(s, kind)
    s.fill()
    s.save()
    s.clip()
    const round = s.createRadialGradient(-0.35, -0.45, 0.1, 0, 0, 1.25)
    round.addColorStop(0, 'rgba(255, 255, 255, .34)')
    round.addColorStop(0.5, 'rgba(255, 255, 255, 0)')
    round.addColorStop(1, 'rgba(30, 0, 30, .42)')
    s.fillStyle = round
    s.fillRect(-2, -2, 4, 4)
    // Fluff.
    const dice = randoms(kind + 8)
    for (let i = 0; i < 150; i++) { s.globalAlpha = 0.1; s.fillStyle = i % 2 ? '#fff' : '#200'; s.fillRect(dice() * 2.2 - 1.1, dice() * 2.2 - 1.1, 0.09, 0.03) }
    s.globalAlpha = 1
    s.strokeStyle = thread
    s.lineWidth = 0.07
    if (kind === 4) for (const k of [-0.62, -0.22, 0.22, 0.62]) { s.setLineDash([0.17, 0.13]); s.beginPath(); s.moveTo(k * 0.4, -0.9); s.quadraticCurveTo(k * 1.7, 0, k * 0.4, 1); s.stroke() }
    s.restore()
    s.strokeStyle = thread
    s.lineWidth = 0.075
    s.setLineDash([0.17, 0.15])
    bodyOf(s, kind, -0.13)
    if (kind !== 3) s.stroke()
    s.setLineDash([])
    // The plum has a ring like Saturn’s.
    if (kind === 2) for (const [c, wide] of [['#5a2b12', 0.24], ['#ffd88a', 0.15]] as const) { s.strokeStyle = c; s.lineWidth = wide; s.beginPath(); s.ellipse(0, 0.05, 1.62, 0.42, -0.32, -0.42, Math.PI + 0.42); s.stroke() }
    s.strokeStyle = '#7a4a24'
    s.lineWidth = 0.15
    s.beginPath()
    s.moveTo(0, -0.86)
    s.quadraticCurveTo(0.02, -1.2, 0.16, -1.42)
    s.stroke()
    leafOf(s, 0.16, -1.18, 0.86, -0.42, '#6f9a35')
  })
  const [skin, thread] = FELT[kind]
  const s = r * (200 / 46)
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.globalAlpha = a
  // The colour comes up from below.
  const green = ripe < 1 ? Math.round(200 * lerp(0.86, 0.2, ripe)) : 0
  if (green) g.drawImage(make('green', '#5f7f3d', '#b9cf7d'), 0, 0, 200, green, -s / 2, -s * 0.54, s, (s * green) / 200)
  g.drawImage(make('ripe', skin, thread), 0, green, 200, 200 - green, -s / 2, -s * 0.54 + (s * green) / 200, s, s * (1 - green / 200))
  g.restore()
}
/** A leaf of felt from its stalk at x y, with a vein sewn on. */
export function leafOf(g: G, x: number, y: number, long: number, turn: number, color: string, flat = 1) {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.scale(1, flat)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(long * 0.25, -long * 0.42, long * 0.72, -long * 0.34, long, 0)
  g.bezierCurveTo(long * 0.72, long * 0.34, long * 0.25, long * 0.42, 0, 0)
  g.fill()
  g.strokeStyle = 'rgba(255, 246, 214, .75)'
  g.lineWidth = long * 0.055
  g.lineCap = 'round'
  g.setLineDash([long * 0.12, long * 0.12])
  g.beginPath()
  g.moveTo(long * 0.1, 0)
  g.lineTo(long * 0.86, 0)
  g.stroke()
  g.restore()
}
/** A vine in chain stitch along `way`, with leaves. `grown`: how much of it there is. */
export function vine(g: G, way: Dot[], r: number, grown: number, a = 1) {
  const n = Math.max(2, Math.round(way.length * grown))
  const part = way.slice(0, n)
  g.globalAlpha = a
  g.lineCap = g.lineJoin = 'round'
  for (const [color, wide] of [['rgba(6, 10, 16, .45)', 0.36], ['#2f5a2c', 0.27], ['#7fa83c', 0.16]] as const) {
    g.strokeStyle = color
    g.lineWidth = r * wide
    line(g, part)
    g.stroke()
  }
  stitch(g, part, '#d5e58a', r * 0.07, r * 0.2, r * 0.12, { shade: 0 })
  for (let i = 3; i < n - 2; i += 4) {
    const [x, y] = way[i]
    const up = Math.atan2(way[i + 1][1] - y, way[i + 1][0] - x)
    const side = (i / 4) % 2 < 1 ? 1 : -1
    leafOf(g, x, y, r * (1.05 + 0.3 * chance(i)) * Math.min(1, (n - i) / 6), up + side * 1.05, side > 0 ? '#6f9a35' : '#4f7d33')
  }
  g.globalAlpha = 1
}
/** A paddle of padded satin, with light around it. */
export function bat(g: G, x: number, y: number, long: number, color: string, thread: string, lit = 0) {
  const wide = long * 0.2
  g.globalCompositeOperation = 'lighter'
  for (const k of [-0.36, -0.12, 0.12, 0.36]) glow(g, x, y + k * long, long * (0.4 + 0.25 * lit), color, 0.34 + 0.6 * lit)
  g.globalCompositeOperation = 'source-over'
  const bar = sprite(`bat ${thread} ${Math.round(long)}`, Math.ceil(wide * 4), Math.ceil(long * 2.4), (s) => {
    s.scale(2, 2)
    s.translate(wide, long * 0.6)
    s.save()
    s.shadowColor = 'rgba(5, 0, 14, .65)'
    s.shadowBlur = 16
    s.shadowOffsetY = 8
    s.fillStyle = thread
    s.beginPath()
    s.roundRect(-wide / 2, -long / 2, wide, long, wide / 2)
    s.fill()
    s.restore()
    s.beginPath()
    s.roundRect(-wide * 0.36, -long / 2 + wide * 0.14, wide * 0.72, long - wide * 0.28, wide * 0.36)
    s.fillStyle = '#fffaf0'
    s.fill()
    s.save()
    s.clip()
    // Threads side by side.
    s.lineWidth = 1
    for (let i = -long / 2 - wide; i < long / 2 + wide; i += 2.2) { s.strokeStyle = `rgba(160, 120, 90, ${lerp(0.16, 0.34, chance(i))})`; s.beginPath(); s.moveTo(-wide / 2, i + wide * 0.3); s.lineTo(wide / 2, i - wide * 0.3); s.stroke() }
    s.restore()
  })
  g.drawImage(bar, x - wide, y - long * 0.6, wide * 2, long * 1.2)
}

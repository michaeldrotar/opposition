import { randoms } from '../../core/sim'
import { apart, at, bar, bow, chance, dot, glow, lerp, line, oval, shape, sheet, shift, shine, spread, sprite, TAU, type G, type Point } from './pen'

/* Cloth, thread and what is sewn from them. */

/** The threads that all cloth is made of, to lay over a whole picture. */
export function weave(g: G, w: number, h: number) {
  const threads = sprite('weave', 96, 96, (s) => {
    const dice = randoms(4)
    for (let i = 0; i < 96; i += 3) for (let j = 0; j < 96; j += 3) {
      const over = (i + j) % 2
      s.fillStyle = over ? '#fff' : '#000'
      s.globalAlpha = 0.045 + 0.075 * dice()
      s.fillRect(i, j, over ? 3 : 2, over ? 2 : 3)
    }
  })
  g.globalAlpha = 0.7
  g.fillStyle = g.createPattern(threads, 'repeat')!
  g.fillRect(0, 0, w, h)
  g.globalAlpha = 1
}

/** Prints for cloth, each in one colour on nothing, 60 by 60. */
const PRINTS: ((s: G, ink: string, dice: () => number) => void)[] = [
  // Plain, with a few loose threads.
  (s, _, dice) => { for (let i = 0; i < 26; i++) s.fillRect(dice() * 60, dice() * 60, 3 + dice() * 4, 0.8) },
  // Dots.
  (s, ink) => { for (let i = 0; i < 16; i++) dot(s, 7.5 + Math.floor(i / 4) * 15 + (i % 2) * 7.5, 7.5 + (i % 4) * 15, 2, ink) },
  // Checks.
  (s) => { s.globalAlpha = 0.5; for (let i = 0; i < 60; i += 12) { s.fillRect(i, 0, 6, 60); s.fillRect(0, i, 60, 6) } },
  // Stripes.
  (s) => { for (let i = 0; i < 6; i++) s.fillRect(0, i * 10, 60, i % 2 ? 1.2 : 3.4) },
  // Seeds.
  (s, ink, dice) => { for (let i = 0; i < 18; i++) oval(s, (i % 5) * 12 + 5, Math.floor(i / 5) * 15 + 6, 3.6, 1.5, dice() * 3, ink) },
  // Herringbone.
  (s, ink) => { for (let x = 0; x < 60; x += 12) for (let y = -8; y < 64; y += 8) line(s, [[x, y], [x + 6, y + 6], [x + 12, y]], ink, 1.6) },
  // Little stars.
  (s, ink) => { for (let i = 0; i < 9; i++) shape(s, [4, 1.2, 4, 1.2, 4, 1.2, 4, 1.2].map((r, k) => [10 + (i % 3) * 20 + Math.cos((k * TAU) / 8) * r, 10 + Math.floor(i / 3) * 20 + Math.sin((k * TAU) / 8) * r]), ink) },
]
const patterns = new Map<string, CanvasPattern>()
export function printOf(print: number, ink: string, turn = 0, scale = 1) {
  const name = `print ${print} ${ink}`
  const made = patterns.get(name) ?? sheet(1, 1).getContext('2d')!.createPattern(sprite(name, 60, 60, (s) => { s.fillStyle = ink; PRINTS[print](s, ink, randoms(print + 2)) }), 'repeat')!
  patterns.set(name, made)
  made.setTransform(new DOMMatrix().rotate((turn * 180) / Math.PI).scale(scale))
  return made
}
/** A piece of cloth that casts a shadow, with its print in `ink`. It is a little higher in the middle, as if there was wool below. */
export function cloth(g: G, points: Point[], color: string, ink: string, print: number, puff: number, scale: number, turn = 0) {
  shape(g, points, color)
  g.shadowColor = 'transparent'
  g.fillStyle = printOf(print, ink, turn, scale)
  g.fill()
  apart(g, () => {
    g.clip()
    const ys = points.map((p) => p[1])
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
    // Dark where it is sewn down, and light where it stands up.
    g.lineJoin = 'round'
    for (const wide of [2, 1.5, 1, 0.5]) line(g, points, 'rgba(10, 4, 20, .10)', puff * wide, true)
    shape(g, points, shift(g, [0, y0], [0, y1], [[0, 'rgba(255, 244, 214, .13)'], [0.5, 'rgba(255, 244, 214, 0)'], [1, 'rgba(10, 0, 20, .13)']]))
  })
}
const unit = ([a, b]: Point, [c, d]: Point): Point => { const l = Math.hypot(c - a, d - b) || 1; return [(c - a) / l, (d - b) / l] }
/** The same shape, this much smaller on every side. */
export function inset(points: Point[], d: number): Point[] {
  const n = points.length
  const area = points.reduce((sum, [x, y], i) => { const [u, v] = points[(i + 1) % n]; return sum + x * v - u * y }, 0)
  return points.map(([x, y], i) => {
    const [ux, uy] = unit(points[(i + n - 1) % n], [x, y]), [vx, vy] = unit([x, y], points[(i + 1) % n])
    const [nx, ny] = [-(uy + vy), ux + vx]
    const m = (Math.sign(area) * d) / Math.max(0.35, (nx * nx + ny * ny) / 2)
    return [x + nx * m, y + ny * m]
  })
}

/** A running stitch. `off` says how far along it the picture begins, so that stitches stay where they are when it gets shorter at the start. */
export const stitch = (g: G, points: Point[], color: string, wide = 2, long = 9, gap = 6, { close = false, off = 0, shade = 0.35 } = {}) => apart(g, () => {
  g.lineCap = g.lineJoin = 'round'
  g.setLineDash([long, gap + wide])
  g.lineDashOffset = off
  if (shade) apart(g, () => {
    g.translate(wide * 0.35, wide * 0.6)
    g.globalAlpha *= shade
    line(g, points, '#0b0412', wide, close)
  })
  line(g, points, color, wide, close)
})

/** Colours of the fruit in a match, in felt: apple, pear, plum, cranberries and gourd. The last is their thread. */
const FELT = [['#d8303a', '#ff8f7e'], ['#b9c93f', '#f2f3a6'], ['#8a4bc9', '#d3a9ff'], ['#d11f56', '#ff97b0'], ['#ef9a2f', '#ffdf95']]
/** Around 0 0, as large as 1. */
function bodyOf(s: G, kind: number, more = 0) {
  s.beginPath()
  const orb = (x: number, y: number, rx: number, ry = rx) => { s.moveTo(x + rx + more, y); s.ellipse(x, y, rx + more, ry + more, 0, 0, TAU) }
  if (kind === 1) {
    s.moveTo(0.34 + more, -0.62)
    s.bezierCurveTo(0.42 + more, -0.1, 0.92 + more, 0.05, 0.9 + more, 0.48)
    s.bezierCurveTo(0.86 + more, 1.06 + more, -0.86 - more, 1.06 + more, -0.9 - more, 0.48)
    s.bezierCurveTo(-0.92 - more, 0.05, -0.42 - more, -0.1, -0.34 - more, -0.62)
    s.bezierCurveTo(-0.3, -1.02 - more, 0.3, -1.02 - more, 0.34 + more, -0.62)
  } else if (kind === 3) { orb(-0.55, 0.32, 0.55); orb(0.55, 0.32, 0.55); orb(0, -0.42, 0.55) }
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
    apart(s, () => {
      s.shadowColor = 'rgba(8, 2, 16, .6)'
      s.shadowBlur = 12
      s.shadowOffsetY = 7
      s.fillStyle = '#fff3d9'
      bodyOf(s, kind, 0.2)
      s.fill()
    })
    bodyOf(s, kind)
    s.fillStyle = skin
    s.fill()
    apart(s, () => {
      s.clip()
      s.fillStyle = spread(s, -0.35, -0.45, 0.1, 0, 0, 1.25, [[0, 'rgba(255, 255, 255, .34)'], [0.5, 'rgba(255, 255, 255, 0)'], [1, 'rgba(30, 0, 30, .42)']])
      s.fillRect(-2, -2, 4, 4)
      // Fluff.
      const dice = randoms(kind + 8)
      s.globalAlpha = 0.1
      for (let i = 0; i < 150; i++) { s.fillStyle = i % 2 ? '#fff' : '#200'; s.fillRect(dice() * 2.2 - 1.1, dice() * 2.2 - 1.1, 0.09, 0.03) }
      s.globalAlpha = 1
      s.setLineDash([0.17, 0.13])
      if (kind === 4) for (const k of [-0.62, -0.22, 0.22, 0.62]) bow(s, [k * 0.4, -0.9], [k * 1.7, 0], [k * 0.4, 1], thread, 0.07)
    })
    if (kind !== 3) apart(s, () => {
      s.strokeStyle = thread
      s.lineWidth = 0.075
      s.setLineDash([0.17, 0.15])
      bodyOf(s, kind, -0.13)
      s.stroke()
    })
    // The plum has a ring like Saturn’s.
    if (kind === 2) for (const [color, wide] of [['#5a2b12', 0.24], ['#ffd88a', 0.15]] as const) {
      s.strokeStyle = color
      s.lineWidth = wide
      s.beginPath()
      s.ellipse(0, 0.05, 1.62, 0.42, -0.32, -0.42, Math.PI + 0.42)
      s.stroke()
    }
    bow(s, [0, -0.86], [0.02, -1.2], [0.16, -1.42], '#7a4a24', 0.15)
    leafOf(s, 0.16, -1.18, 0.86, -0.42, '#6f9a35')
  })
  const [skin, thread] = FELT[kind]
  const s = r * (200 / 46)
  // The colour comes up from below.
  const green = ripe < 1 ? Math.round(200 * lerp(0.86, 0.2, ripe)) : 0
  at(g, x, y, turn, [s / 200, s / 200], () => {
    g.globalAlpha = a
    if (green) g.drawImage(make('green', '#5f7f3d', '#b9cf7d'), 0, 0, 200, green, -100, -108, 200, green)
    g.drawImage(make('ripe', skin, thread), 0, green, 200, 200 - green, -100, green - 108, 200, 200 - green)
  })
}
/** A leaf of felt from its stalk at x y, with a vein sewn on. */
export const leafOf = (g: G, x: number, y: number, long: number, turn: number, color: string, flat = 1) => at(g, x, y, turn, [long, long * flat], () => {
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(0.25, -0.42, 0.72, -0.34, 1, 0)
  g.bezierCurveTo(0.72, 0.34, 0.25, 0.42, 0, 0)
  g.fill()
  g.lineCap = 'round'
  g.setLineDash([0.12, 0.12])
  line(g, [[0.1, 0], [0.86, 0]], 'rgba(255, 246, 214, .75)', 0.055)
})
/** A vine in chain stitch along `way`, with leaves. `grown`: how much of it there is. */
export function vine(g: G, way: Point[], r: number, grown: number, a = 1) {
  const n = Math.max(2, Math.round(way.length * grown))
  const part = way.slice(0, n)
  g.globalAlpha = a
  g.lineCap = g.lineJoin = 'round'
  for (const [color, wide] of [['rgba(6, 10, 16, .45)', 0.36], ['#2f5a2c', 0.27], ['#7fa83c', 0.16]] as const) line(g, part, color, r * wide)
  stitch(g, part, '#d5e58a', r * 0.07, r * 0.2, r * 0.12, { shade: 0 })
  for (let i = 3; i < n - 2; i += 4) {
    const [[x, y], [nx, ny]] = [way[i], way[i + 1]]
    const side = (i / 4) % 2 < 1 ? 1 : -1
    leafOf(g, x, y, r * (1.05 + 0.3 * chance(i)) * Math.min(1, (n - i) / 6), Math.atan2(ny - y, nx - x) + side * 1.05, side > 0 ? '#6f9a35' : '#4f7d33')
  }
  g.globalAlpha = 1
}
/** A paddle of padded satin, with light around it. */
export function bat(g: G, x: number, y: number, long: number, color: string, thread: string, lit: number) {
  const wide = long * 0.2
  shine(g, () => { for (const k of [-0.36, -0.12, 0.12, 0.36]) glow(g, x, y + k * long, long * (0.4 + 0.25 * lit), color, 0.34 + 0.6 * lit) })
  const made = sprite(`bat ${thread} ${Math.round(long)}`, Math.ceil(wide * 4), Math.ceil(long * 2.4), (s) => {
    s.scale(2, 2)
    s.translate(wide, long * 0.6)
    s.shadowColor = 'rgba(5, 0, 14, .65)'
    s.shadowBlur = 16
    s.shadowOffsetY = 8
    bar(s, -wide / 2, -long / 2, wide, long, thread)
    s.shadowColor = 'transparent'
    bar(s, -wide * 0.36, -long / 2 + wide * 0.14, wide * 0.72, long - wide * 0.28, '#fffaf0')
    s.clip()
    // Threads side by side.
    for (let i = -long / 2 - wide; i < long / 2 + wide; i += 2.2) line(s, [[-wide / 2, i + wide * 0.3], [wide / 2, i - wide * 0.3]], `rgba(160, 120, 90, ${lerp(0.16, 0.34, chance(i))})`, 1)
  })
  g.drawImage(made, x - wide, y - long * 0.6, wide * 2, long * 1.2)
}

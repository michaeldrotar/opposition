import { BIRD, EGG, SHELLS, WINGS } from '../../art/easter'
import { randoms } from '../../core/sim'
import { ball, chance, clamp, ease, glow, lerp, paddle, stars, TAU, trail, type G, type Scene, type View } from '../scenes'

/* Starlings: the whole screen is the shell of a starling’s egg, which is blue and has speckles. It has broken open, and in the sky behind it a point is played: the ball bounces off the eggs until starlings hatch. */

type Point = [x: number, y: number]
/** How far around the hole a point of its edge is, from 0 to 1, and how far out. */
interface Hole { x: number; y: number; w: number; h: number; edge: Point[]; rim: Point[] }

const INK = '#0d4353'
const YOLK = '#ffc83a'

/** The hole is jagged, and wide enough for a court. */
function holeOf(v: View): Hole {
  const { x, y, w, h } = v.box('.hole')
  const n = v.tall ? 30 : 38
  const deep = v.tall ? 11 : 30
  const at = (i: number, out: number): Point => {
    const a = ((i + 0.35 * (chance(i + 3) - 0.5)) / n) * TAU
    // Between a circle and a box. On a wide screen it leans, to leave room for the name.
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const r = (Math.abs(c) ** 3.4 + Math.abs(s) ** 3.4) ** (-1 / 3.4)
    const [px, py] = [c * r * (w / 2 + out), s * r * (h / 2 + out)]
    const lean = v.tall ? 0 : -py * 0.13 * clamp(0.5 - px / w)
    return [x + w / 2 + px + lean, y + h / 2 + py]
  }
  const tooth = (i: number) => (i % 2 ? 0 : -deep * (0.55 + 0.6 * chance(i)))
  const edge = Array.from({ length: n }, (_, i) => at(i, tooth(i)))
  const thick = v.tall ? 4 : 9
  const rim = Array.from({ length: n }, (_, i) => at(i, tooth(i) + thick * (0.7 + 0.9 * chance(i + 60))))
  return { x, y, w, h, edge, rim }
}
function outline(g: G, points: Point[]) {
  g.beginPath()
  for (const at of points) g.lineTo(...at)
  g.closePath()
}

/* The point that is played, over and over: from the middle to paddle 0 or 1 at some height, or off one of the eggs, and past the rival in the end. On its way the ball stays clear of all other eggs, in a hole of any shape. */

const LAID = [
  { u: 0.28, v: -0.72, n: 1 },
  { u: 0.76, v: 0.64, n: 2 },
  { u: 0.71, v: -0.41, n: 0 },
  { u: 0.24, v: 0.72, n: 3 },
]
type Stop = { side: 0 | 1; v: number } | { egg: number } | { u: number; v: number }
const POINT: Stop[] = [
  { u: 0.5, v: 0 }, { side: 0, v: -0.12 }, { egg: 2 }, { side: 1, v: 0.02 }, { egg: 1 }, { side: 0, v: 0.01 }, { egg: 2 }, { side: 1, v: -0.17 }, { egg: 3 },
  { side: 0, v: 0.36 }, { egg: 0 }, { side: 1, v: 0.03 }, { side: 0, v: -0.18 }, { egg: 1 }, { side: 1, v: -0.45 }, { egg: 3 }, { side: 0, v: 0.31 }, { u: 1.13, v: -0.78 },
]
/** Seconds that the ball takes across the court, and that the court rests between two points. */
const CROSS = 1.55
const REST = 2
/** Seconds that a starling takes to the paddle. */
const FLIGHT = 0.9

interface Step { t: number; at: Point; stop: Stop }
interface Play { key: string; place: (u: number, v: number) => Point; size: number; long: number; steps: Step[]; round: number }
let known: Play | null = null
/** Where everything is in this hole, and when the ball gets there. */
function playIn(v: View, hole: Hole): Play {
  const key = [hole.x, hole.y, hole.w, hole.h].join()
  if (known?.key === key) return known
  const [side, above] = v.tall ? [42, 40] : [hole.w * 0.15, hole.h * 0.13]
  const lean = v.tall ? 0 : hole.h * 0.025
  const place = (u: number, across: number): Point => [lerp(hole.x + side, hole.x + hole.w - side, u) - across * lean * (1 - u), hole.y + hole.h / 2 + across * (hole.h / 2 - above)]
  const size = Math.min((hole.w - 2 * side) * 0.082, hole.h * 0.105)
  const r = size * 1.12
  const flat = POINT.map((stop): Point => ('side' in stop ? place(stop.side, stop.v) : 'egg' in stop ? place(LAID[stop.egg].u, LAID[stop.egg].v) : place(stop.u, stop.v)))
  // A ball leaves an egg at the angle at which it came: it touches it halfway between the two directions.
  const spots = flat.map((at, i): Point => {
    if (!('egg' in POINT[i])) return at
    let touch = at
    for (let k = 0; k < 12; k++) {
      const [a, b] = [flat[i - 1], flat[i + 1]].map(([x, y]) => { const [dx, dy] = [x - touch[0], y - touch[1]]; const d = Math.hypot(dx, dy); return [dx / d, dy / d] })
      const [nx, ny] = [a[0] + b[0], a[1] + b[1]]
      const d = Math.hypot(nx, ny) || 1
      touch = [at[0] + (nx / d) * r, at[1] + (ny / d) * r]
    }
    return touch
  })
  const speed = (hole.w - 2 * side) / CROSS
  let t = 0
  const steps = spots.map((at, i) => ({ t: (t += i ? Math.hypot(at[0] - spots[i - 1][0], at[1] - spots[i - 1][1]) / speed : 0.9), at, stop: POINT[i] }))
  return (known = { key, place, size, long: v.tall ? hole.h * 0.26 : clamp(hole.h * 0.21, 80, 170), steps, round: t + REST })
}
function ballAt({ steps }: Play, t: number): Point {
  const i = steps.findIndex((step) => step.t > t)
  if (i < 0) return steps.at(-1)!.at
  if (!i) return steps[0].at
  const [a, b] = [steps[i - 1], steps[i]]
  const k = (t - a.t) / (b.t - a.t)
  return [lerp(a.at[0], b.at[0], k), lerp(a.at[1], b.at[1], k)]
}

/** The eggs that have opened by then, each with who it belongs to, and when. */
function hatched({ steps }: Play, t: number) {
  const hits = new Map<number, number>()
  return steps.flatMap((step, i) => {
    if (!('egg' in step.stop) || step.t > t) return []
    const { egg } = step.stop
    hits.set(egg, (hits.get(egg) ?? 0) + 1)
    return hits.get(egg) === 2 ? [{ egg, who: (steps[i - 1].stop as { side: 0 | 1 }).side, t: step.t }] : []
  })
}

const paths = new Map<string, Path2D>()
const path = (d: string) => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d)!

/** Painted, and with a light side, like a small planet. `turn` moves what is painted on it around. */
function egg(g: G, x: number, y: number, r: number, tilt: number, turn: number, n: number, crack = 0) {
  const { shell, paint, also, how } = SHELLS[n]
  g.save()
  g.translate(x, y)
  g.globalCompositeOperation = 'lighter'
  glow(g, 0, 0, r * 2.1, shell, 0.5)
  g.globalCompositeOperation = 'source-over'
  g.rotate(tilt)
  g.scale(r, r)
  g.fillStyle = shell
  g.fill(path(EGG))
  g.save()
  g.clip(path(EGG))
  /** Around the egg at this height, bent like what is painted on something round. */
  const round = (at: number, a: number): Point => [Math.sin(a), at + 0.16 * Math.cos(a)]
  const band = (at: number, wide: number, color: string, zig = 0) => {
    g.strokeStyle = color
    g.lineWidth = wide
    g.lineJoin = 'round'
    g.beginPath()
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48 - 0.5) * Math.PI
      const [u, w] = round(at, a)
      g.lineTo(u, w + zig * (Math.abs(((((a + turn) * 7) / Math.PI) % 2 + 2) % 2 - 1) * 2 - 1))
    }
    g.stroke()
  }
  const dots = (at: number, many: number, size: number, color: string) => {
    g.fillStyle = color
    for (let i = 0; i < many; i++) {
      const a = ((((turn + (i * TAU) / many) % TAU) + TAU) % TAU) - Math.PI
      if (Math.abs(a) > 1.5) continue
      g.beginPath()
      g.ellipse(...round(at, a), size * Math.cos(a), size, 0, 0, TAU)
      g.fill()
    }
  }
  if (how === 'zigzag') { band(-0.1, 0.11, paint, 0.13); band(-0.68, 0.09, also); band(0.42, 0.1, also) }
  if (how === 'dots') { dots(-0.6, 9, 0.11, paint); dots(-0.14, 10, 0.13, also); dots(0.36, 10, 0.12, paint) }
  if (how === 'bands') { band(-0.62, 0.1, paint); band(-0.12, 0.27, also); band(0.4, 0.1, paint); dots(-0.12, 11, 0.075, paint) }
  const dark = g.createRadialGradient(-0.32, -0.42, 0.1, -0.1, -0.1, 1.35)
  for (const [at, color] of [[0, 'rgba(255,255,255,.5)'], [0.3, 'rgba(255,255,255,0)'], [0.62, 'rgba(50,10,90,0)'], [1, 'rgba(45,8,85,.72)']] as const) dark.addColorStop(at, color)
  g.fillStyle = dark
  g.fillRect(-1.2, -1.3, 2.4, 2.6)
  g.restore()
  if (crack) {
    g.lineJoin = g.lineCap = 'round'
    g.globalAlpha = crack
    g.beginPath()
    for (const at of [[-0.88, -0.06], [-0.6, -0.36], [-0.32, 0.02], [0, -0.38], [0.28, 0], [0.56, -0.32], [0.89, -0.02]] as Point[]) g.lineTo(...at)
    g.moveTo(0, -0.38)
    g.lineTo(0.16, -0.7)
    for (const [color, wide] of [['#3b1650', 0.2], ['#fff2ae', 0.085]] as const) {
      g.strokeStyle = color
      g.lineWidth = wide
      g.stroke()
    }
  }
  g.restore()
}

/** `s` is how long it is, `face` 1 to the right and −1 to the left, and `flap` from −1 to 1. */
function bird(g: G, x: number, y: number, s: number, face: number, tilt: number, flap: number, body = '#fff4d6', wing = '#ffd27a') {
  g.save()
  g.translate(x, y)
  g.rotate(tilt)
  g.scale((s / 110) * face, s / 110)
  const feather = (d: string, color: string) => {
    g.save()
    g.translate(0, -4)
    g.scale(1, flap)
    g.translate(0, 4)
    g.fillStyle = color
    g.fill(path(d))
    g.restore()
  }
  feather(WINGS[0], '#e8a94f')
  g.fillStyle = body
  g.fill(path(BIRD))
  g.fillStyle = '#ff8a2c'
  g.fill(path('M50-5L35-10L36-2Z'))
  g.fillStyle = '#2a1340'
  g.beginPath()
  g.arc(26, -11, 3, 0, TAU)
  g.fill()
  feather(WINGS[1], wing)
  g.restore()
}

const PETALS = ['#ffd3e2', '#fff1f5', '#ffb3cb']
function blossom(g: G, x: number, y: number, r: number, turn: number) {
  for (let i = 0; i < 5; i++) {
    const a = turn + (i * TAU) / 5
    g.fillStyle = PETALS[i % 2]
    g.beginPath()
    g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.56, r * 0.42, a, 0, TAU)
    g.fill()
  }
  g.fillStyle = '#e24b7c'
  g.beginPath()
  g.arc(x, y, r * 0.2, 0, TAU)
  g.fill()
  g.fillStyle = YOLK
  for (let i = 0; i < 5; i++) {
    const a = turn + ((i + 0.5) * TAU) / 5
    g.beginPath()
    g.arc(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32, r * 0.07, 0, TAU)
    g.fill()
  }
}
/** A twig in bloom that reaches from the edge over the shell and into the hole. */
function twig(g: G, x: number, y: number, angle: number, long: number, thick: number, seed: number) {
  const [x1, y1] = [x + Math.cos(angle) * long, y + Math.sin(angle) * long]
  const [mx, my] = [lerp(x, x1, 0.5) + Math.sin(angle) * long * 0.12, lerp(y, y1, 0.5) - Math.cos(angle) * long * 0.12]
  g.strokeStyle = '#4a2438'
  g.lineCap = 'round'
  g.lineWidth = thick
  g.beginPath()
  g.moveTo(x, y)
  g.quadraticCurveTo(mx, my, x1, y1)
  g.stroke()
  if (thick > 3) for (let i = 0; i < 3; i++) twig(g, lerp(x, x1, 0.35 + i * 0.27) + Math.sin(angle) * long * 0.05, lerp(y, y1, 0.35 + i * 0.27) - Math.cos(angle) * long * 0.05, angle + (i % 2 ? 0.75 : -0.7) + 0.3 * (chance(seed + i) - 0.5), long * (0.52 - i * 0.07), thick * 0.5, seed * 2 + i + 1)
  for (let i = 0; i < 3; i++) blossom(g, lerp(x, x1, 0.45 + i * 0.27) + (chance(seed + i * 3) - 0.5) * 16, lerp(y, y1, 0.45 + i * 0.27) + (chance(seed + i * 5) - 0.5) * 16, long * 0.02 + 8 + 5 * chance(seed + i), seed + i)
}

export const easter: Scene = {
  still: 5.35,
  top: '6, 44, 58',
  back(g, v) {
    const { w, h, tall } = v
    const hole = holeOf(v)
    const [cx, cy] = [hole.x + hole.w / 2, hole.y + hole.h / 2]
    // The sky first: a morning in spring, with a sun like the yolk.
    const dawn = g.createLinearGradient(0, hole.y, 0, hole.y + hole.h)
    for (const [at, color] of [[0, '#1d0f52'], [0.4, '#5a2a94'], [0.72, '#c4539a'], [1, '#ff9f7a']] as const) dawn.addColorStop(at, color)
    g.fillStyle = dawn
    g.fillRect(hole.x - 40, hole.y - 40, hole.w + 80, hole.h + 80)
    g.save()
    g.beginPath()
    g.rect(hole.x, hole.y, hole.w, hole.h * 0.7)
    g.clip()
    stars(g, v, tall ? 260 : 620)
    g.restore()
    g.globalCompositeOperation = 'lighter'
    const dice = randoms(8)
    for (let i = 0; i < 26; i++) glow(g, hole.x + dice() * hole.w, hole.y + hole.h * (0.05 + 0.55 * dice()), hole.h * (0.16 + 0.2 * dice()), ['#7a5cff', '#ff7ac0', '#4fc3ff'][i % 3], 0.13)
    const [sx, sy, sr] = [cx + hole.w * 0.06, hole.y + hole.h * 0.985, hole.h * 0.2]
    glow(g, sx, sy, sr * 5, '#ffb054', 0.75)
    glow(g, sx, sy, sr * 2.6, '#ffd97a', 0.8)
    g.globalCompositeOperation = 'source-over'
    const yolk = g.createRadialGradient(sx - sr * 0.3, sy - sr * 0.45, 0, sx, sy, sr)
    for (const [at, color] of [[0, '#fff3b8'], [0.45, '#ffd24a'], [1, '#ffa62b']] as const) yolk.addColorStop(at, color)
    g.fillStyle = yolk
    g.beginPath()
    g.arc(sx, sy, sr, 0, TAU)
    g.fill()

    // Then the shell around the hole.
    const around = (points: Point[]) => {
      outline(g, points)
      g.rect(0, 0, w, h)
    }
    const shell = g.createRadialGradient(w * (tall ? 0.4 : 0.22), h * (tall ? 0.72 : 0.5), 0, w * (tall ? 0.45 : 0.36), h * (tall ? 0.66 : 0.5), Math.hypot(w, h) * (tall ? 0.62 : 0.6))
    for (const [at, color] of [[0, '#d3f7f1'], [0.45, '#a9e8e5'], [0.78, '#6cc7cd'], [1, '#2f8d9c']] as const) shell.addColorStop(at, color)
    g.save()
    g.shadowColor = 'rgba(12, 4, 40, .75)'
    g.shadowBlur = tall ? 16 : 36
    g.shadowOffsetY = tall ? 4 : 10
    g.fillStyle = '#f3fffa'
    around(hole.edge)
    g.fill('evenodd')
    g.restore()
    g.fillStyle = shell
    around(hole.rim)
    g.fill('evenodd')
    // Speckles, but no large ones behind the words.
    g.save()
    around(hole.rim)
    g.clip('evenodd')
    const words = v.box('.words')
    for (let i = 0; i < (tall ? 210 : 620); i++) {
      const [x, y, big] = [dice() * w, dice() * h, dice() ** 4]
      const near = x > words.x && x < words.x + words.w * (tall ? 1 : 0.94) && y > words.y - 10 && y < words.y + words.h + 10
      const r = (tall ? 0.8 : 1.1) + big * (near ? 1.4 : tall ? 5 : 9)
      g.globalAlpha = near ? 0.16 : 0.3 + 0.35 * dice()
      g.fillStyle = i % 3 ? '#1c6675' : '#7a4a52'
      g.beginPath()
      g.ellipse(x, y, r, r * (0.6 + 0.4 * dice()), dice() * 3, 0, TAU)
      g.fill()
    }
    // Cracks run from the points of the hole into the shell.
    g.lineJoin = g.lineCap = 'round'
    hole.rim.forEach(([x, y], i) => {
      if (i % 2 === 0 || chance(i + 20) < 0.35) return
      const way = Math.atan2(y - cy, x - cx)
      const long = (tall ? 26 : 110) * (0.4 + chance(i + 8))
      const points: Point[] = [[x, y]]
      for (let k = 1; k <= 5; k++) {
        const off = (k % 2 ? 1 : -1) * long * 0.07 * (0.5 + chance(i * 9 + k))
        points.push([x + Math.cos(way) * (long * k) / 5 - Math.sin(way) * off, y + Math.sin(way) * (long * k) / 5 + Math.cos(way) * off])
      }
      for (let k = 1; k <= 5; k++) for (const [color, wide, shift] of [['#f3fffa', 1.2, 1.2], [INK, 2.4, 0]] as const) {
        g.globalAlpha = 0.75
        g.strokeStyle = color
        g.lineWidth = (wide * (6 - k)) / 5
        g.beginPath()
        g.moveTo(points[k - 1][0] + shift, points[k - 1][1] + shift)
        g.lineTo(points[k][0] + shift, points[k][1] + shift)
        g.stroke()
      }
    })
    g.restore()
    g.globalAlpha = 1
  },
  front(g, v, time) {
    const { w, h, tall } = v
    const hole = holeOf(v)
    const play = playIn(v, hole)
    const { place, size, long, steps, round } = play
    const t = ((time % round) + round) % round
    const end = steps.at(-1)!.t
    const inside = () => { g.save(); outline(g, hole.edge); g.clip() }
    const [cx, cy] = [hole.x + hole.w / 2, hole.y + hole.h / 2]

    // A flock that bends and folds on its way over the sky, light in front of the dark and dark in front of the shell.
    const flock = () => {
      g.beginPath()
      const n = tall ? 240 : 620
      const [mx, my] = [cx + hole.w * (0.24 + 0.2 * Math.sin(time * 0.13 + 0.4)), hole.y + hole.h * (0.2 + 0.05 * Math.sin(time * 0.23))]
      for (let i = 0; i < n; i++) {
        // Where it is along the flock, and how far from its middle there.
        const k = ((chance(i) + time * 0.012) % 1) * 2 - 1
        const off = (chance(i + 300) + chance(i + 900) - 1) * (0.25 + 0.75 * Math.sin(k * 2.6 + time * 0.37) ** 2) * (1 - k * k * 0.8)
        const x = mx + k * hole.w * 0.3 + off * hole.w * 0.05
        const y = my + Math.sin(k * 3.1 + time * 0.31) * hole.h * 0.085 + off * hole.h * 0.13
        const s = (tall ? 1.3 : 2.5) * (0.7 + 0.7 * chance(i + 40))
        const wing = Math.sin(time * 9 + i * 1.7) * s * 0.7
        g.moveTo(x - s * 1.4, y - wing)
        g.quadraticCurveTo(x - s * 0.4, y - s * 0.4, x, y + s * 0.2)
        g.quadraticCurveTo(x + s * 0.4, y - s * 0.4, x + s * 1.4, y - wing)
        g.quadraticCurveTo(x + s * 0.4, y + s * 0.4, x, y + s * 0.9)
        g.quadraticCurveTo(x - s * 0.4, y + s * 0.4, x - s * 1.4, y - wing)
      }
    }
    inside()
    g.globalAlpha = 0.62
    g.fillStyle = '#ffe9c2'
    flock()
    g.fill()
    g.globalAlpha = 1

    const born = hatched(play, t)
    LAID.forEach(({ u, v: across, n }, i) => {
      const [x, y] = place(u, across)
      const hits = steps.filter((s) => 'egg' in s.stop && s.stop.egg === i && s.t <= t)
      const ago = hits.length ? t - hits.at(-1)!.t : 9
      if (hits.length < 2) {
        // Those that hatched are there again for the next point.
        const again = i === 0 ? 1 : ease(clamp(t / 0.8))
        const shake = 0.2 * Math.exp(-ago * 5) * Math.sin(ago * 34)
        if (again > 0.02) egg(g, x, y + 3 * Math.sin(time * 0.9 + i), size * again, (i % 2 ? 0.2 : -0.2) + 0.05 * Math.sin(time * 0.8 + i * 2) + shake, time * 0.4 + i, n, hits.length ? clamp(ago * 12) * clamp((round - t) * 2) : 0)
        return
      }
      if (ago > 1.3) return
      const { shell, paint, also } = SHELLS[n]
      g.globalCompositeOperation = 'lighter'
      glow(g, x, y, size * 2.6, '#ffe28a', 0.8 * clamp(ago * 8) * (1 - ago / 1.3))
      g.globalCompositeOperation = 'source-over'
      for (let k = 0; k < 13; k++) {
        const a = (k * TAU) / 13 + chance(k + i)
        const far = size * (0.55 + (1 - (1 - ago / 1.3) ** 2) * (1.1 + 1.3 * chance(k * 3 + i)))
        const r = size * (0.2 + 0.22 * chance(k + 9))
        g.save()
        g.translate(x + Math.cos(a) * far, y + Math.sin(a) * far + ago * ago * size * 0.5)
        g.rotate(a + ago * (k % 2 ? 4 : -4))
        g.globalAlpha = clamp((1.3 - ago) * 2.2)
        g.fillStyle = [shell, shell, paint, shell, also][k % 5]
        g.beginPath()
        for (const [px, py] of [[-1, -0.5], [-0.3, -0.9], [0.4, -0.6], [1, -0.7], [0.7, 0.4], [0.1, 0.1], [-0.4, 0.7]]) g.lineTo(px * r, py * r)
        g.fill()
        g.restore()
      }
      g.globalAlpha = 1
    })

    // The ball, which leaves at the end of the point.
    if (t >= 0.35) {
      const [x, y] = ballAt(play, t)
      const from = Math.max(steps[0].t, t - 0.36)
      if (t < end + 0.36 && t > steps[0].t) trail(g, Array.from({ length: 30 }, (_, i) => ballAt(play, lerp(from, t, i / 29))), long * 0.13, '#fff0c0')
      if (t < end) ball(g, x, y, long * 0.066 * ease(clamp((t - 0.35) * 3)), '#ffe08a')
    }

    let pet = { x: 0, y: 0, s: 0 }
    // Both paddles, each longer by the starlings that it has. They fly off before the next point.
    for (const side of [0, 1] as const) {
      const mine = steps.filter((s) => 'side' in s.stop && s.stop.side === side)
      const next = mine.find((s) => s.t > t)
      const last = mine.findLast((s) => s.t <= t)
      const home = place(side, 0)
      const [a, b] = [last?.at ?? home, next?.at ?? (side && t < end ? place(1, -0.2) : home)]
      const [since, until] = [last?.t ?? 0, next?.t ?? (side && t < end ? end : round)]
      const k = ease(clamp((t - since - 0.15) / Math.max(0.3, (until - since) * 0.75)))
      const own = born.filter(({ who }) => who === side)
      const gone = ease(clamp((t - end - 0.8) / 0.8))
      const grown = own.reduce((sum, s) => sum + ease(clamp((t - s.t - FLIGHT * 0.8) / 0.4)), 0) * (1 - gone)
      const reach = long * (1 + 0.24 * grown)
      const lit = last ? Math.exp(-(t - last.t) * 5) : 0
      const [x, y] = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]
      const out = side ? 1 : -1
      const px = x + out * long * 0.13
      paddle(g, px, y, reach, false, side ? '#ff9a6b' : '#7fc4ff', lit)
      g.globalCompositeOperation = 'source-over'
      const s = tall ? 25 : clamp(long * 0.36, 34, 58)
      own.forEach((one, i) => {
        const q = (t - one.t) / FLIGHT
        const seat: Point = [px + out * s * 0.5, y + (i % 2 ? 1 : -1) * reach * 0.36]
        if (gone) {
          bird(g, seat[0] + out * gone * hole.w * 0.12, seat[1] - gone * hole.h * 0.4, s, out, -out * 0.4, Math.sin(time * 24 + i))
          return
        }
        if (q >= 1) return bird(g, ...seat, s, -out, 0, 0.35 + 0.12 * Math.sin(time * 7 + i))
        const e = ease(clamp(q))
        const [ex, ey] = place(LAID[one.egg].u, LAID[one.egg].v)
        bird(g, lerp(ex, seat[0], e), lerp(ey, seat[1], e) - Math.sin(e * Math.PI) * hole.h * 0.1, s * (1 + 0.7 * Math.sin(e * Math.PI)), Math.sign(seat[0] - ex), 0, Math.sin(time * 26))
      })
      if (!side) pet = { x: px, y: y - reach / 2, s }
    }
    g.restore()

    // In front of the shell: the companion, the flock where it leaves the sky, the twig and what falls.
    g.save()
    outline(g, hole.edge)
    g.rect(0, 0, w, h)
    g.clip('evenodd')
    g.globalAlpha = 0.55
    g.fillStyle = INK
    flock()
    g.fill()
    g.restore()
    g.globalAlpha = 1
    // The reward: a larger one follows this player's paddle, and flies a loop with every point.
    const { s } = pet
    const joy = clamp((t - end) / 1.5)
    const turn = joy < 1 ? ease(joy) * TAU * 2 : 0
    const wide = Math.sin(joy * Math.PI) * s * 0.9
    const [bx, by] = [pet.x - s * 0.15 + Math.sin(turn) * wide, pet.y - s * 0.75 - (1 - Math.cos(turn)) * wide * 0.7 + 3 * Math.sin(time * 2.4)]
    for (let i = 0; i < 7; i++) {
      const q = (time * 0.55 + i * 0.618) % 1
      glow(g, bx - s * (0.35 + 0.5 * q), by + s * (0.1 + 0.75 * q) + (chance(i) - 0.5) * s * 0.5, s * 0.17 * (1 - q * 0.5), '#ffe08a', Math.sin(q * Math.PI))
    }
    bird(g, bx, by, s * 1.35, 1, -0.12, Math.sin(time * (joy > 0 && joy < 1 ? 24 : 13)))
    const sway = 0.012 * Math.sin(time * 0.6)
    if (tall) twig(g, w + 6, hole.y + hole.h + 16, Math.PI + 0.42 + sway, 80, 5, 3)
    else twig(g, w + 10, h + 6, Math.PI + 0.5 + sway, clamp(w * 0.2, 170, 320), 11, 3)
    const words = v.box('.words')
    for (let i = 0; i < (tall ? 14 : 30); i++) {
      const fall = (chance(i) + time * (0.022 + 0.02 * chance(i + 30))) % 1
      const x = (((chance(i + 99) - fall * 0.22 + 0.02 * Math.sin(time * 0.8 + i)) % 1) + 1) % 1 * w
      const y = fall * (h + 40) - 20
      if (x < words.x + words.w * (tall ? 1 : 0.92) && y > words.y - 14 && y < words.y + words.h + 14) continue
      g.save()
      g.translate(x, y)
      g.rotate(time * (0.5 + 0.5 * chance(i)) + i)
      g.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(time * 1.1 + i)))
      g.fillStyle = PETALS[i % 3]
      g.beginPath()
      g.ellipse(0, 0, tall ? 4.5 : 7, tall ? 3 : 4.6, 0, 0, TAU)
      g.fill()
      g.restore()
    }
  },
}

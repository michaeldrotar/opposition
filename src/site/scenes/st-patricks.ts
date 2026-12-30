import { randoms } from '../../core/sim'
import { ball, chance, clamp, ease, fill, glow, land, lerp, paddle, shade, stars, trail, type G, type Scene, type View } from '../scenes'
import { ARCHES } from './st-patricks.words'

/* Moonbow: a rainbow at night over a lake, which makes a whole circle of it. Two play below it: into its near end for a fast shot, into its far end by mistake, which brings the ball back, or past both of them. Where a shot of the left one bounces off the water, the reward springs up. */

const TAU = Math.PI * 2
/** From the inside to the outside. */
const COLORS = [[143, 91, 255], [79, 107, 255], [40, 184, 255], [47, 224, 138], [217, 238, 63], [255, 166, 46], [255, 74, 61]]
const tint = (k: number, a = 1) => {
  const at = clamp(k) * 6
  const i = Math.min(5, Math.floor(at))
  return `rgba(${COLORS[i].map((v, c) => Math.round(lerp(v, COLORS[i + 1][c], at - i))).join()}, ${a})`
}
const hex = (k: number) => `#${COLORS[Math.round(clamp(k) * 6)].map((v) => v.toString(16).padStart(2, '0')).join('')}`

/** The rainbow on the screen: the middle between its feet, how far they are from it, how high it is and how wide its band. */
interface Arch { x: number; y: number; a: number; b: number; thick: number }
function archOf(v: View): Arch {
  const wide = v.box('h2 .wide')
  const [box, shape] = wide.w ? [wide, ARCHES.wide] : [v.box('h2 .tall'), ARCHES.tall]
  const k = box.w / shape.w
  return { x: box.x + box.w / 2, y: box.y + box.h, a: shape.a * k, b: shape.b * k, thick: shape.thick * k }
}
/** A place on it: `k` from its left foot to its right one, `lane` from its inside, 0, to its outside. */
const on = ({ x, y, a, b, thick }: Arch, k: number, lane: number): [number, number] => {
  const inner = thick * (1 - lane)
  return [x - Math.cos(k * Math.PI) * (a - inner), y - Math.sin(k * Math.PI) * (b - inner)]
}
/** All of its colours, each going over into the next. They fade out to both sides over `soft`. */
function band(g: G, { x, y, a, b, thick }: Arch, alpha: number, soft = 0.1) {
  const n = Math.ceil(thick * 1.5)
  g.lineWidth = thick / n + 0.9
  for (let i = 0; i <= n; i++) {
    const k = i / n
    // Slightly past the first and the last colour, so that those are as wide as the others.
    g.strokeStyle = tint(k * 1.1 - 0.05, alpha * clamp(Math.min(k / soft, (1 - k) / soft)))
    g.beginPath()
    g.ellipse(x, y, a - thick * (1 - k), b - thick * (1 - k), 0, Math.PI, TAU)
    g.stroke()
  }
}
/** A boat with two who watch, and their lantern. */
function boat(g: G, x: number, y: number, s: number, t: number) {
  const bob = Math.sin(t * 0.9) * s * 0.03
  g.globalCompositeOperation = 'lighter'
  glow(g, x + s * 0.8, y - s * 0.62 + bob, s * 1.3, '#ffb84d', 0.55)
  for (let i = 0; i < 6; i++) {
    g.fillStyle = `rgba(255, 196, 96, ${0.34 - i * 0.05})`
    g.fillRect(x + s * (0.8 - 0.14 - 0.03 * i) + Math.sin(t * 1.6 + i) * s * 0.05, y + s * (0.16 + i * 0.13), s * (0.28 + 0.06 * i), Math.max(1, s * 0.04))
  }
  g.globalCompositeOperation = 'source-over'
  g.save()
  g.translate(x, y + bob)
  g.rotate(0.02 * Math.sin(t * 0.7))
  g.fillStyle = g.strokeStyle = '#010f0d'
  g.beginPath()
  g.moveTo(-s, -s * 0.3)
  g.quadraticCurveTo(0, s * 0.02, s * 0.98, -s * 0.36)
  g.quadraticCurveTo(s * 0.7, s * 0.14, s * 0.2, s * 0.14)
  g.lineTo(-s * 0.4, s * 0.14)
  g.quadraticCurveTo(-s * 0.85, s * 0.1, -s, -s * 0.3)
  g.fill()
  for (const [at, high] of [[-0.34, 0.52], [0.16, 0.46]]) {
    g.beginPath()
    g.moveTo(s * (at - 0.16), 0)
    g.quadraticCurveTo(s * (at - 0.15), -s * high, s * at, -s * high)
    g.quadraticCurveTo(s * (at + 0.15), -s * high, s * (at + 0.15), 0)
    g.fill()
    g.beginPath()
    g.arc(s * (at - 0.01), -s * (high + 0.1), s * 0.105, 0, TAU)
    g.fill()
  }
  g.lineWidth = Math.max(1, s * 0.035)
  g.beginPath()
  g.moveTo(s * 0.8, -s * 0.2)
  g.lineTo(s * 0.8, -s * 0.78)
  g.stroke()
  g.fillStyle = '#ffe2a0'
  g.fillRect(s * 0.75, -s * 0.72, s * 0.1, s * 0.15)
  g.restore()
}
/** The ring at each foot, that catches the ball. */
function ring(g: G, x: number, y: number, r: number, lit: number) {
  g.globalCompositeOperation = 'lighter'
  glow(g, x, y, r * 2.6, '#8dffd0', 0.3 + 0.5 * lit)
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = 'rgba(4, 50, 42, .9)'
  g.beginPath()
  g.arc(x, y, r * 0.5, 0, TAU)
  g.fill()
  g.lineWidth = r * 0.095
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = tint(i / 6, 0.92)
    g.beginPath()
    g.arc(x, y, r * (0.5 + i * 0.083), 0, TAU)
    g.stroke()
  }
}

/** How a shot flies: into the near end and over to the other player, into the far end and back to who hit it, off the water, or just across. */
type Way = 'near' | 'far' | 'water' | 'across'
/** The rally, which starts again after its last shot. Who hits, and where: above the rings, -1 is as high as it gets, or below them, 1. `lane` is the colour that it rides on, from the inside, 0. Outer ones leave upwards and inner ones downwards, as in the game. */
const RALLY: { side: 0 | 1; at: number; way: Way; lane?: number }[] = [
  { side: 0, at: 0.4, way: 'near', lane: 0.12 },
  { side: 1, at: 0.7, way: 'across' },
  { side: 0, at: -0.2, way: 'far', lane: 0.3 },
  { side: 0, at: 0.8, way: 'across' },
  { side: 1, at: -0.2, way: 'near', lane: 0.97 },
  { side: 0, at: -1, way: 'water' },
  { side: 1, at: -0.7, way: 'far', lane: 0.15 },
  { side: 1, at: 0.3, way: 'across' },
  { side: 0, at: -0.2, way: 'water' },
  { side: 1, at: -0.2, way: 'across' },
]
/** How long a ball takes from one paddle to the other, and how much faster it leaves the rainbow if it went into its near end. */
const [ACROSS, KICK] = [1.5, 2.2]

type Point = [number, number]
interface Court { arch: Arch; x: Point; long: number; ring: number; size: number; surface: number; tall: boolean }
function courtOf(v: View): Court {
  const arch = archOf(v)
  const long = v.tall ? 66 : clamp(v.h * 0.165, 84, 160)
  const out = Math.min(arch.x - (v.tall ? 13 : clamp(v.w * 0.032, 20, 60)), arch.a * 1.45)
  return { arch, x: [arch.x - out, arch.x + out], long, ring: arch.thick * 0.86, size: long * 0.066, surface: arch.y + long * 0.69, tall: v.tall }
}
/** Where a ball is hit, so that it can pass the rings above or below. */
function heightOf({ arch: { y, a }, x, ring, size, long, surface }: Court, at: number) {
  const clear = ring + size + 5
  const [out, foot] = [(x[1] - x[0]) / 2, (x[1] - x[0]) / 2 - a]
  // Off the water in the middle of the lake it has to come over both of them.
  const f = foot / (out * 0.92)
  const over = (clear + (surface - y) * f) / (1 - f)
  if (at < 0) return y - over + at * long * 0.45
  // Below the near one, on its way up over the far one.
  const g = foot / (out * 2)
  const under = Math.min((clear + (over + long * 0.09) * g) / (1 - g), surface - y)
  return y + lerp(under, surface - y, at)
}

interface Shot { side: 0 | 1; way: Way; lane: number; from: Point; to: Point; start: number; long: number; /** When it goes into the rainbow and comes out, or when it touches the water, and where that is. */ on: number; off: number; touch: Point }
/** Every shot of the rally on this court, and how long all of them take. */
function rallyOf(c: Court) {
  const { arch, x, ring, surface } = c
  const pace = (x[1] - x[0]) / ACROSS
  const round = Math.PI * Math.sqrt(((arch.a - arch.thick / 2) ** 2 + (arch.b - arch.thick / 2) ** 2) / 2)
  let start = 0
  const shots = RALLY.map(({ side, at, way, lane = 0.5 }, n): Shot => {
    const next = RALLY[(n + 1) % RALLY.length]
    const [from, to]: Point[] = [[x[side], heightOf(c, at)], [x[next.side], heightOf(c, next.at)]]
    const shot: Shot = { side, way, lane, from, to, start, long: ACROSS, on: Infinity, off: Infinity, touch: to }
    if (way === 'water') {
      // It leaves the water as steeply as it came.
      const q = (surface - from[1]) / (2 * surface - from[1] - to[1])
      Object.assign(shot, { on: q * ACROSS, touch: [lerp(from[0], to[0], q), surface] })
    } else if (way !== 'across') {
      const foot = way === 'near' ? side : 1 - side
      const touch: Point = [on(arch, foot, 0.5)[0], arch.y + (0.5 - lane) * ring]
      const [out] = on(arch, 1 - foot, lane)
      shot.touch = touch
      shot.on = Math.abs(touch[0] - from[0]) / pace
      shot.off = shot.on + round / (pace * (way === 'near' ? (1 + KICK) / 2 : 1.2))
      shot.long = shot.off + Math.abs(to[0] - out) / (pace * (way === 'near' ? KICK : 1.2))
    }
    start += shot.long
    return shot
  })
  return { shots, long: start }
}
type Rally = ReturnType<typeof rallyOf>
/** The shots up to this moment, the last one first, and how long ago each was hit. */
function lately({ shots, long }: Rally, t: number, n: number): { shot: Shot; ago: number }[] {
  const at = ((t % long) + long) % long
  const last = shots.findLastIndex(({ start }) => start <= at)
  return Array.from({ length: n }, (_, i) => {
    const k = last - i
    return { shot: shots[(k + shots.length) % shots.length], ago: at - shots[(k + shots.length) % shots.length].start + (k < 0 ? long : 0) }
  })
}
const between = (from: Point, to: Point, k: number): Point => [lerp(from[0], to[0], k), lerp(from[1], to[1], k)]
/** Where on the rainbow it enters, 0 or 1. */
const footOf = ({ way, side }: Shot) => (way === 'near' ? side : 1 - side)
/** How far along the rainbow it is by then. Into the near end it gets faster all the way. */
const along = ({ way }: Shot, q: number) => (way === 'near' ? (q * (2 + (KICK - 1) * q)) / (1 + KICK) : q)
const rides = ({ way }: Shot) => way === 'near' || way === 'far'
function spot({ arch }: Court, rally: Rally, t: number): Point {
  const [{ shot, ago }] = lately(rally, t, 1)
  const { way, from, to, touch, lane } = shot
  if (way === 'across') return between(from, to, ago / shot.long)
  if (ago < shot.on) return between(from, touch, ago / shot.on)
  if (way === 'water') return between(touch, to, (ago - shot.on) / (shot.long - shot.on))
  const foot = footOf(shot)
  if (ago > shot.off) return between(on(arch, 1 - foot, lane), to, (ago - shot.off) / (shot.long - shot.off))
  const k = along(shot, (ago - shot.on) / (shot.off - shot.on))
  // From where it came into the ring onto its colour.
  const [start, at] = [on(arch, foot, lane), on(arch, foot ? 1 - k : k, lane)]
  const still = 1 - ease(clamp(k / 0.1))
  return [at[0] + (touch[0] - start[0]) * still, at[1] + (touch[1] - start[1]) * still]
}
/** Where the middle of a paddle is: at its last hit, then with the ball for a while, and in time at its next one. */
function reach(c: Court, rally: Rally, side: 0 | 1, t: number): [y: number, ago: number] {
  const mine = rally.shots.filter((shot) => shot.side === side)
  const at = ((t % rally.long) + rally.long) % rally.long
  const k = mine.findLastIndex(({ start }) => start <= at)
  const [last, next] = [mine[(k + mine.length) % mine.length], mine[(k + 1) % mine.length]]
  const ago = at - last.start + (k < 0 ? rally.long : 0)
  const all = (next.start - last.start + rally.long) % rally.long
  // The ball is off its middle, further in than out.
  const hold = ({ from: [, y] }: Shot) => y + c.long * (y < c.arch.y ? 0.16 : -0.24)
  const home = c.arch.y - c.long * 0.5
  const follow = home + clamp((spot(c, rally, t)[1] - home) * 0.45, -c.long * 0.6, c.long * 0.4)
  const q = ago / all
  return [lerp(lerp(hold(last), follow, ease(clamp(q / 0.4))), hold(next), ease(clamp((q - 0.42) / 0.57))), ago]
}

/** A tower as they stand by lakes in Ireland, round and with a pointed roof. */
function tower(g: G, x: number, y: number, s: number) {
  g.beginPath()
  g.moveTo(x - s * 0.1, y)
  g.lineTo(x - s * 0.075, y - s * 0.8)
  g.lineTo(x - s * 0.092, y - s * 0.8)
  g.lineTo(x, y - s)
  g.lineTo(x + s * 0.092, y - s * 0.8)
  g.lineTo(x + s * 0.075, y - s * 0.8)
  g.lineTo(x + s * 0.1, y)
  g.fill()
}
/** Three stones with a fourth one on top. */
function dolmen(g: G, x: number, y: number, s: number) {
  for (const [dx, w, h, lean] of [[-0.42, 0.16, 0.6, 0.05], [0.02, 0.14, 0.5, -0.03], [0.42, 0.18, 0.52, -0.06]]) {
    g.beginPath()
    g.moveTo(x + (dx - w) * s, y)
    g.lineTo(x + (dx - w * 0.7 + lean) * s, y - h * s)
    g.lineTo(x + (dx + w * 0.7 + lean) * s, y - h * s)
    g.lineTo(x + (dx + w) * s, y)
    g.fill()
  }
  g.beginPath()
  g.moveTo(x - 0.78 * s, y - 0.62 * s)
  g.lineTo(x - 0.5 * s, y - 0.84 * s)
  g.lineTo(x + 0.6 * s, y - 0.68 * s)
  g.lineTo(x + 0.74 * s, y - 0.48 * s)
  g.lineTo(x - 0.7 * s, y - 0.54 * s)
  g.fill()
}
/** Four leaves among the stars. */
function clover(g: G, x: number, y: number, s: number) {
  const points: [number, number][] = []
  for (let leaf = 0; leaf < 4; leaf++) for (const [out, off] of [[0.66, -0.66], [1, -0.36], [0.78, 0], [1, 0.36], [0.66, 0.66]]) {
    const a = leaf * (Math.PI / 2) + Math.PI / 4 + off
    points.push([x + Math.cos(a) * out * s, y + Math.sin(a) * out * s])
  }
  g.strokeStyle = 'rgba(190, 255, 215, .3)'
  g.lineWidth = 1
  g.beginPath()
  for (let leaf = 0; leaf < 4; leaf++) { g.moveTo(x, y); for (let i = 0; i < 5; i++) g.lineTo(...points[leaf * 5 + i]); g.lineTo(x, y) }
  g.moveTo(x, y)
  g.quadraticCurveTo(x + s * 0.02, y + s * 0.8, x + s * 0.3, y + s * 1.35)
  g.stroke()
  for (const [i, [px, py]] of [...points, [x, y], [x + s * 0.3, y + s * 1.35]].entries()) glow(g, px, py, s * (0.1 + 0.07 * chance(i)), '#e9fff0', 1)
}

/** The rainbow on its own, to mirror it in the lake. */
let mirror: HTMLCanvasElement | undefined
export const moonbow: Scene = {
  still: 0.85,
  back(g, v) {
    const { w, h, tall } = v
    const arch = archOf(v)
    const { x, y, a, b, thick } = arch
    const at = clamp(y / h, 0.2, 0.9)
    fill(g, v, [[0, '#010d10'], [at * 0.45, '#04282a'], [at * 0.85, '#0c5a4a'], [at, '#2c9a72'], [at, '#0f5f4c'], [Math.min(1, at + 0.12), '#073a34'], [1, '#021513']])
    stars(g, { ...v, h: y * 0.8 }, tall ? 90 : 260, '#eafff2')
    clover(g, w * (tall ? 0.91 : 0.915), y * (tall ? 0.38 : 0.36), tall ? 20 : 46)
    // Inside a rainbow the sky is brighter.
    g.save()
    g.beginPath()
    g.ellipse(x, y, a - thick, b - thick, 0, Math.PI, TAU)
    g.clip()
    const inside = g.createRadialGradient(x, y, 0, x, y, a)
    inside.addColorStop(0, 'rgba(120, 255, 200, .3)')
    inside.addColorStop(1, 'rgba(90, 220, 180, .06)')
    g.fillStyle = inside
    g.fillRect(0, 0, w, h)
    g.restore()
    const m = tall ? 0.42 : clamp(h / 900, 0.6, 1.2)
    const hills = (color: string, high: number, seed: number) => {
      const top = (k: number) => y - m * high * (0.42 + 0.34 * Math.sin(k * 5.2 + seed) + 0.2 * Math.sin(k * 11 + seed * 2) + (Math.abs(k - 0.5) * 2) ** 2 * 0.55)
      g.save()
      g.beginPath()
      g.rect(0, 0, w, y)
      g.clip()
      land(g, v, color, top)
      g.restore()
      return top
    }
    hills('#1c7a5c', 128, 1.2)
    hills('#115944', 84, 4)
    const near = hills('#08372c', 46, 2.2)
    g.fillStyle = '#08372c'
    const [left, right] = tall ? [0.09, 0.93] : [0.075, 0.935]
    tower(g, right * w, near(right) + 4, 118 * m)
    dolmen(g, left * w, near(left) + 4, 34 * m)
    g.save()
    g.beginPath()
    g.rect(0, 0, w, y)
    g.clip()
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i <= 26; i++) { const [px, py] = on(arch, i / 26, 0.5); glow(g, px, py, thick * 2.6, '#7dffd0', 0.13) }
    g.globalCompositeOperation = 'source-over'
    band(g, arch, 0.9)
    g.restore()
    mirror = Object.assign(document.createElement('canvas'), { width: Math.ceil(2 * a + 4), height: Math.ceil(b + 4) })
    band(mirror.getContext('2d')!, { x: a + 2, y: b + 2, a, b, thick }, 0.9)
    // The far shore.
    g.fillStyle = 'rgba(190, 255, 220, .5)'
    g.fillRect(0, y - 0.5, w, 1.2)
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const c = courtOf(v)
    const { arch: { x, y, a, b, thick } } = c
    const rally = rallyOf(c)
    // The lake moves, and the rainbow in it.
    const step = 3
    if (mirror) for (let d = 0; d < Math.min(b, h - y); d += step) {
      const sway = (1 + d * 0.035) * Math.sin(d * 0.16 - t * 1.5) + d * 0.012 * Math.sin(d * 0.05 + t * 0.7)
      g.globalAlpha = 0.55 * (1 - d / (b * 1.15))
      g.drawImage(mirror, 0, Math.max(0, mirror.height - 2 - d - step), mirror.width, step, x - a - 2 + sway, y + d, mirror.width, step + 0.5)
    }
    const dice = randoms(17)
    g.fillStyle = '#c8ffe4'
    for (let i = 0; i < (tall ? 46 : 120); i++) {
      const deep = dice() ** 1.5
      const px = dice() * w
      const wide = (8 + 46 * dice()) * (0.4 + deep) * (tall ? 0.6 : 1)
      g.globalAlpha = (0.05 + 0.16 * dice()) * (0.55 + 0.45 * Math.sin(t * (0.5 + dice()) + i))
      g.fillRect(px + 5 * Math.sin(t * 0.4 + i) - wide / 2, y + 3 + deep * (h - y), wide, 1 + deep)
    }
    g.globalAlpha = 1
    // What can be read is on the lake.
    const words = ['.twist', '.win', '.act'].map(v.box)
    const [left, top] = [Math.min(...words.map((o) => o.x)), Math.min(...words.map((o) => o.y))]
    shade(g, { x: left, y: top, w: Math.max(...words.map((o) => o.x + o.w)) - left, h: Math.max(...words.map((o) => o.y + o.h)) - top }, '#032a25', tall ? 0.62 : 0.75, tall ? 50 : 70)
    // Out of the way of the ball.
    boat(g, w * (tall ? 0.42 : 0.1) + 14 * Math.sin(t * 0.07), h - (tall ? 50 : 34), tall ? 30 : clamp(w * 0.022, 18, 36), t)

    const past = lately(rally, t, 4)
    const [now] = past
    const color = rides(now.shot) && now.ago > now.shot.on ? hex(now.shot.lane) : '#ffd75e'
    // The colour that it rides on lights up behind it.
    for (const { shot, ago } of past) {
      if (!rides(shot)) continue
      const foot = footOf(shot)
      g.globalCompositeOperation = 'lighter'
      g.lineCap = 'butt'
      for (let i = 0; i < 90; i++) {
        // When it was there, the other way round from how far it was.
        const passed = clamp((ago - shot.on) / (shot.off - shot.on))
        const k = i / 90
        if (k > along(shot, passed)) break
        const q = shot.way === 'near' ? (Math.sqrt(1 + (KICK ** 2 - 1) * k) - 1) / (KICK - 1) : k
        const lit = Math.max(0, 1 - (ago - shot.on - q * (shot.off - shot.on)) / 1.6) ** 1.6
        if (lit < 0.02) continue
        const [from, to] = [on(c.arch, foot ? 1 - k : k, shot.lane), on(c.arch, foot ? 1 - k - 1 / 90 : k + 1 / 90, shot.lane)]
        for (const [thickness, alpha] of [[0.34, 0.35], [0.12, 0.9]]) {
          g.strokeStyle = tint(shot.lane, alpha * lit)
          g.lineWidth = thick * thickness
          g.beginPath()
          g.moveTo(...from)
          g.lineTo(...to)
          g.stroke()
        }
      }
    }
    g.globalCompositeOperation = 'source-over'
    for (const foot of [0, 1] as const) {
      const [fx, fy] = on(c.arch, foot, 0.5)
      const lit = past.map(({ shot, ago }) => {
        const since = rides(shot) ? ago - (foot === footOf(shot) ? shot.on : shot.off) : -1
        return since < 0 ? 0 : Math.exp(-since * 2.5) * ease(clamp(since * 9))
      })
      ring(g, fx, fy, c.ring, Math.max(...lit))
    }
    // Where it touched the lake: rings on the water, and after a shot of this player the reward.
    for (const { shot, ago } of past) {
      const gone = ago - shot.on
      if (shot.way !== 'water' || gone < 0 || gone > 2.6) continue
      const [px, py] = shot.touch
      for (let i = 0; i < 3; i++) {
        const q = gone / 1.8 - i * 0.16
        if (q <= 0 || q >= 1) continue
        g.strokeStyle = `rgba(214, 255, 232, ${0.7 * (1 - q)})`
        g.lineWidth = 1.6
        g.beginPath()
        g.ellipse(px, py, c.long * 0.95 * q, c.long * 0.17 * q, 0, 0, TAU)
        g.stroke()
      }
      if (shot.side) continue
      const open = 1 - (1 - clamp(gone / 0.5)) ** 3
      const fade = 1 - ease(clamp((gone - 1.5) / 1))
      const r = c.long * 0.6
      for (const [up, alpha] of [[-1, 1], [1, 0.4]]) for (let i = 0; i < 7; i++) {
        g.strokeStyle = tint(i / 6, 0.95 * alpha * fade)
        g.lineWidth = r * 0.068
        g.beginPath()
        g.ellipse(px, py, r * (0.52 + i * 0.066), r * (0.52 + i * 0.066) * (up > 0 ? 0.3 : 1), 0, (up * Math.PI) / 2 - (Math.PI / 2) * open, (up * Math.PI) / 2 + (Math.PI / 2) * open)
        g.stroke()
      }
    }
    trail(g, Array.from({ length: 40 }, (_, i) => spot(c, rally, t - 0.5 + (0.5 * i) / 39)), c.long * 0.13, color, 0.95)
    ball(g, ...spot(c, rally, t), c.size, color)
    for (const side of [0, 1] as const) {
      const [py, ago] = reach(c, rally, side, t)
      paddle(g, c.x[side], py, c.long, false, side ? '#ffb35e' : '#7fd0ff', Math.exp(-ago * 5))
    }
    g.globalCompositeOperation = 'source-over'
  },
}

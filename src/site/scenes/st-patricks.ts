import { randoms } from '../../core/sim'
import { ball, chance, clamp, ease, fill, glow, land, lerp, paddle, shade, stars, trail, type G, type Scene, type View } from '../scenes'
import { ARCHES } from './st-patricks.words'

/* Moonbow: a rainbow at night over a lake, which makes a whole circle of it. The ball rides over it to the other side, or bounces off the water, where the reward springs up. */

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

/** Shots by turns from the left and the right: over the rainbow or off the water. How long each part of one takes. */
const [TO, RIDE, OFF, LOW] = [0.42, 1.45, 0.42, 1.9]
const RIDES = [true, false, false, true]
const long = (n: number) => (RIDES[n % 4] ? TO + RIDE + OFF : LOW)
const ROUND = [0, 1, 2, 3].reduce((sum, n) => sum + long(n), 0)
interface Shot { n: number; side: 0 | 1; ride: boolean; ago: number; lane: number; at: number }
function shotAt(t: number): Shot {
  const round = Math.floor(t / ROUND)
  let ago = t - round * ROUND
  let i = 0
  while (i < 3 && ago >= long(i)) ago -= long(i++)
  const n = round * 4 + i
  return { n, side: (i % 2) as 0 | 1, ride: RIDES[i], ago, lane: chance(n + 3), at: 0.42 + 0.16 * chance(n + 8) }
}
interface Court { arch: Arch; x: [number, number]; long: number; tall: boolean }
const courtOf = (v: View): Court => {
  const arch = archOf(v)
  const out = v.tall ? 13 : clamp(v.w * 0.032, 20, 60)
  return { arch, x: [out, v.w - out], long: v.tall ? 66 : clamp(v.h * 0.165, 84, 160), tall: v.tall }
}
/** How high a paddle meets the ball of a shot. */
const meet = ({ arch, long }: Court, n: number) => arch.y - long * (0.28 + 0.75 * chance(n + 40))
/** The surface that the ball bounces off, a bit into the lake. */
const surface = ({ arch, long }: Court) => arch.y + long * 0.3
function spot(c: Court, t: number): [number, number] {
  const { n, side, ride, ago, lane, at } = shotAt(t)
  const [from, to] = [[c.x[side], meet(c, n)], [c.x[1 - side], meet(c, n + 1)]]
  if (!ride) {
    const q = ago / LOW
    const [mx, my] = [lerp(from[0], to[0], at), surface(c)]
    return q < at ? [lerp(from[0], mx, q / at), lerp(from[1], my, q / at)] : [lerp(mx, to[0], (q - at) / (1 - at)), lerp(my, to[1], (q - at) / (1 - at))]
  }
  const way = (k: number) => (side ? 1 - k : k)
  if (ago < TO) { const [x, y] = on(c.arch, way(0), lane); return [lerp(from[0], x, ago / TO), lerp(from[1], y, ago / TO)] }
  if (ago < TO + RIDE) return on(c.arch, way((ago - TO) / RIDE), lane)
  const [x, y] = on(c.arch, way(1), lane)
  const q = (ago - TO - RIDE) / OFF
  return [lerp(x, to[0], q), lerp(y, to[1], q)]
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
  still: 1.32,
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
    if (tall) boat(g, w * 0.42 + 14 * Math.sin(t * 0.07), h - 50, 30, t)
    else boat(g, x - a * 1.24 + 14 * Math.sin(t * 0.07), y + (top - y) * 0.62, clamp(w * 0.022, 18, 36), t)

    const now = shotAt(t)
    const color = now.ride && now.ago > TO ? hex(now.lane) : '#ffd75e'
    const size = c.long * 0.066
    // The colour that it rides on lights up behind it.
    for (const back of [0, long(((now.n - 1) % 4 + 4) % 4)]) {
      const s = back ? shotAt(t - now.ago - 0.001) : now
      const ago = back ? now.ago + long(s.n % 4) : now.ago
      if (!s.ride) continue
      g.globalCompositeOperation = 'lighter'
      g.lineCap = 'butt'
      for (let i = 0; i < 90; i++) {
        const k = i / 90
        const since = ago - TO - k * RIDE
        const lit = since < 0 ? 0 : Math.max(0, 1 - since / 1.6) ** 1.6
        if (lit < 0.02) continue
        const [from, to] = [on(c.arch, s.side ? 1 - k : k, s.lane), on(c.arch, s.side ? 1 - k - 1 / 90 : k + 1 / 90, s.lane)]
        for (const [thickness, alpha] of [[0.34, 0.35], [0.12, 0.9]]) {
          g.strokeStyle = tint(s.lane, alpha * lit)
          g.lineWidth = thick * thickness
          g.beginPath()
          g.moveTo(...from)
          g.lineTo(...to)
          g.stroke()
        }
      }
    }
    g.globalCompositeOperation = 'source-over'
    /** How long ago a ball went through the ring at this foot. */
    const since = (foot: 0 | 1) => (now.ride ? now.ago - (foot === now.side ? TO : TO + RIDE) : -1)
    for (const foot of [0, 1] as const) {
      const [fx, fy] = on(c.arch, foot, 0.5)
      const s = since(foot)
      ring(g, fx, fy, thick * 0.86, s < 0 ? 0 : Math.exp(-s * 2.5) * ease(clamp(s * 9)))
    }
    // Where it touched the lake: rings on the water, and after a shot of this player the reward.
    for (const back of [0, 1]) {
      const s = back ? shotAt(t - now.ago - 0.001) : now
      const gone = (back ? now.ago + long(((now.n - 1) % 4 + 4) % 4) : now.ago) - (s.ride ? 0 : s.at * LOW)
      if (s.ride || gone < 0 || gone > 2.6) continue
      const [px, py] = [lerp(c.x[s.side], c.x[1 - s.side], s.at), surface(c)]
      for (let i = 0; i < 3; i++) {
        const q = gone / 1.8 - i * 0.16
        if (q <= 0 || q >= 1) continue
        g.strokeStyle = `rgba(214, 255, 232, ${0.7 * (1 - q)})`
        g.lineWidth = 1.6
        g.beginPath()
        g.ellipse(px, py, c.long * 0.95 * q, c.long * 0.17 * q, 0, 0, TAU)
        g.stroke()
      }
      if (s.side) continue
      const open = 1 - (1 - clamp(gone / 0.5)) ** 3
      const fade = 1 - ease(clamp((gone - 1.5) / 1))
      const r = c.long * (tall ? 0.6 : 0.74)
      for (const [up, alpha] of [[-1, 1], [1, 0.4]]) for (let i = 0; i < 7; i++) {
        g.strokeStyle = tint(i / 6, 0.95 * alpha * fade)
        g.lineWidth = r * 0.068
        g.beginPath()
        g.ellipse(px, py, r * (0.52 + i * 0.066), r * (0.52 + i * 0.066) * (up > 0 ? 0.6 : 1), 0, (up * Math.PI) / 2 - (Math.PI / 2) * open, (up * Math.PI) / 2 + (Math.PI / 2) * open)
        g.stroke()
      }
    }
    trail(g, Array.from({ length: 40 }, (_, i) => spot(c, t - 0.5 + (0.5 * i) / 39)), c.long * 0.13, color, 0.95)
    ball(g, ...spot(c, t), size, color)
    for (const side of [0, 1] as const) {
      // Each has the time of two shots to get to the next one.
      const own = now.side === side
      const [from, to] = own ? [now.n, now.n + 2] : [now.n - 1, now.n + 1]
      const all = own ? long(now.n % 4) + long((now.n + 1) % 4) : long((((now.n - 1) % 4) + 4) % 4) + long(now.n % 4)
      const gone = own ? now.ago : all - long(now.n % 4) + now.ago
      paddle(g, c.x[side], lerp(meet(c, from), meet(c, to), ease(clamp((gone / all - 0.12) / 0.7))), c.long, false, side ? '#ffb35e' : '#7fd0ff', own ? Math.exp(-now.ago * 5) : 0)
    }
    g.globalCompositeOperation = 'source-over'
  },
}

import { randoms } from '../../core/sim'
import { along, apart, at, ball, between, bow, chance, clamp, dot, ease, fill, glow, land, lerp, line, paddle, shade, shape, sheet, shine, spread, stars, TAU, trail, wrap, type G, type Point, type Scene, type View } from './pen'
import { ARCHES } from './st-patricks.words'

/* Moonbow: a rainbow at night over a lake, which makes a whole circle of it. Two play below it: into its near end for a fast shot, into its far end by mistake, which brings the ball back, or past both of them. Where a shot of the left one bounces off the water, the reward springs up. */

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
function archOf({ box }: View): Arch {
  const shape = box('h2 .wide').w ? 'wide' : 'tall'
  const { x, y, w, h } = box(`h2 .${shape}`)
  const { w: whole, a, b, thick } = ARCHES[shape]
  const k = w / whole
  return { x: x + w / 2, y: y + h, a: a * k, b: b * k, thick: thick * k }
}
/** A place on it: `k` from its left foot to its right one, `lane` from its inside, 0, to its outside. */
const on = ({ x, y, a, b, thick }: Arch, k: number, lane: number): Point => {
  const inner = thick * (1 - lane)
  return [x - Math.cos(k * Math.PI) * (a - inner), y - Math.sin(k * Math.PI) * (b - inner)]
}
function ellipse(g: G, x: number, y: number, rx: number, ry: number, color: string, wide: number, start = 0, end = TAU) {
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, start, end)
  g.strokeStyle = color
  g.lineWidth = wide
  g.stroke()
}
/** All of its colours, each going over into the next. They fade out to both sides. */
function band(g: G, { x, y, a, b, thick }: Arch) {
  const n = Math.ceil(thick * 1.5)
  for (let i = 0; i <= n; i++) {
    const inner = thick * (1 - i / n)
    // Slightly past the first and the last colour, so that those are as wide as the others.
    ellipse(g, x, y, a - inner, b - inner, tint((i / n) * 1.1 - 0.05, 0.9 * clamp(Math.min(i, n - i) / n / 0.1)), thick / n + 0.9, Math.PI)
  }
}
/** A boat with two who watch, and their lantern. */
function boat(g: G, x: number, y: number, s: number, t: number) {
  const bob = Math.sin(t * 0.9) * s * 0.03
  shine(g, () => {
    glow(g, x + s * 0.8, y - s * 0.62 + bob, s * 1.3, '#ffb84d', 0.55)
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(255, 196, 96, ${0.34 - i * 0.05})`
      g.fillRect(x + s * (0.66 - 0.03 * i) + Math.sin(t * 1.6 + i) * s * 0.05, y + s * (0.16 + i * 0.13), s * (0.28 + 0.06 * i), Math.max(1, s * 0.04))
    }
  })
  at(g, x, y + bob, 0.02 * Math.sin(t * 0.7), [s, s], () => {
    const dark = '#010f0d'
    g.fillStyle = dark
    g.fill(new Path2D('M-1-.3Q0 .02 .98-.36Q.7 .14 .2 .14L-.4 .14Q-.85 .1-1-.3'))
    for (const [x, high] of [[-0.34, 0.52], [0.16, 0.46]]) {
      g.beginPath()
      g.moveTo(x - 0.16, 0)
      g.quadraticCurveTo(x - 0.15, -high, x, -high)
      g.quadraticCurveTo(x + 0.15, -high, x + 0.15, 0)
      g.fill()
      dot(g, x - 0.01, -high - 0.1, 0.105, dark)
    }
    line(g, [[0.8, -0.2], [0.8, -0.78]], dark, Math.max(1 / s, 0.035))
    g.fillStyle = '#ffe2a0'
    g.fillRect(0.75, -0.72, 0.1, 0.15)
  })
}
/** The ring at each foot, that catches the ball. */
function ring(g: G, [x, y]: Point, r: number, lit: number) {
  shine(g, () => glow(g, x, y, r * 2.6, '#8dffd0', 0.3 + 0.5 * lit))
  dot(g, x, y, r * 0.5, 'rgba(4, 50, 42, .9)')
  for (let i = 0; i < 7; i++) ellipse(g, x, y, r * (0.5 + i * 0.083), r * (0.5 + i * 0.083), tint(i / 6, 0.92), r * 0.095)
}

/** The rally, which starts again after its last shot. Who hits, and where: above the rings, -1 is as high as it gets, or below them, 1. How it flies: into the near end and over to the other player, into the far end and back to who hit it, off the water, or just across. `lane` is the colour that it rides on, from the inside, 0. Outer ones leave upwards and inner ones downwards, as in the game. */
const RALLY: { side: 0 | 1; at: number; way: 'near' | 'far' | 'water' | 'across'; lane?: number }[] = [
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

function courtOf(v: View) {
  const arch = archOf(v)
  const long = v.tall ? 66 : clamp(v.h * 0.165, 84, 160)
  const out = Math.min(arch.x - (v.tall ? 13 : clamp(v.w * 0.032, 20, 60)), arch.a * 1.45)
  return { arch, out, x: [arch.x - out, arch.x + out], long, ring: arch.thick * 0.86, size: long * 0.066, surface: arch.y + long * 0.69 }
}
type Court = ReturnType<typeof courtOf>
/** Where a ball is hit, so that it can pass the rings above or below. */
function heightOf({ arch: { y, a }, out, ring, size, long, surface }: Court, at: number) {
  const clear = ring + size + 5
  const deep = surface - y
  // Off the water in the middle of the lake it has to come over both of them.
  const f = (out - a) / (out * 0.92)
  const over = (clear + deep * f) / (1 - f)
  if (at < 0) return y - over + at * long * 0.45
  // Below the near one, on its way up over the far one.
  const g = (out - a) / (out * 2)
  const under = Math.min((clear + (over + long * 0.09) * g) / (1 - g), deep)
  return y + lerp(under, deep, at)
}

/** `on`, `off`: when it goes into the rainbow, at its `foot` 0 or 1, and comes out, or when it touches the water. `touch`: where that is. */
interface Shot { side: 0 | 1; way: string; lane: number; foot: number; rides: boolean; from: Point; to: Point; start: number; long: number; on: number; off: number; touch: Point }
/** Every shot of the rally on this court, and how long all of them take. */
function rallyOf(c: Court) {
  const { arch, x, ring, surface } = c
  const pace = (x[1] - x[0]) / ACROSS
  const round = Math.PI * Math.sqrt(((arch.a - arch.thick / 2) ** 2 + (arch.b - arch.thick / 2) ** 2) / 2)
  let start = 0
  const shots = RALLY.map(({ side, at, way, lane = 0.5 }, n): Shot => {
    const next = RALLY[(n + 1) % RALLY.length]
    const [from, to]: Point[] = [[x[side], heightOf(c, at)], [x[next.side], heightOf(c, next.at)]]
    const shot: Shot = { side, way, lane, foot: way === 'near' ? side : 1 - side, rides: way === 'near' || way === 'far', from, to, start, long: ACROSS, on: Infinity, off: Infinity, touch: to }
    if (way === 'water') {
      // It leaves the water as steeply as it came.
      const q = (surface - from[1]) / (2 * surface - from[1] - to[1])
      shot.on = q * ACROSS
      shot.touch = [lerp(from[0], to[0], q), surface]
    } else if (shot.rides) {
      const kick = way === 'near' ? KICK : 1.2
      shot.touch = [on(arch, shot.foot, 0.5)[0], arch.y + (0.5 - lane) * ring]
      shot.on = Math.abs(shot.touch[0] - from[0]) / pace
      shot.off = shot.on + round / (pace * (way === 'near' ? (1 + KICK) / 2 : kick))
      shot.long = shot.off + Math.abs(to[0] - on(arch, 1 - shot.foot, lane)[0]) / (pace * kick)
    }
    start += shot.long
    return shot
  })
  /** The shots up to this moment, the last one first, and how long ago each was hit. */
  const lately = (t: number, n: number) => {
    let ago = wrap(t, start)
    const last = shots.findLastIndex((shot) => shot.start <= ago)
    ago -= shots[last].start
    return Array.from({ length: n }, (_, i) => {
      const shot = shots[wrap(last - i, shots.length)]
      if (i) ago += shot.long
      return { shot, ago }
    })
  }
  return { shots, long: start, lately }
}
type Rally = ReturnType<typeof rallyOf>
/** How far along the rainbow it is by then. Into the near end it gets faster all the way. */
const ridden = ({ way }: Shot, q: number) => (way === 'near' ? (q * (2 + (KICK - 1) * q)) / (1 + KICK) : q)
function spot({ arch }: Court, { lately }: Rally, t: number): Point {
  const [{ shot, ago }] = lately(t, 1)
  const { way, from, to, touch, lane, foot, long } = shot
  if (way === 'across') return between(from, to, ago / long)
  if (ago < shot.on) return between(from, touch, ago / shot.on)
  if (way === 'water') return between(touch, to, (ago - shot.on) / (long - shot.on))
  if (ago > shot.off) return between(on(arch, 1 - foot, lane), to, (ago - shot.off) / (long - shot.off))
  const k = ridden(shot, (ago - shot.on) / (shot.off - shot.on))
  // From where it came into the ring onto its colour.
  const [start, at] = [on(arch, foot, lane), on(arch, foot ? 1 - k : k, lane)]
  const still = 1 - ease(k / 0.1)
  return [at[0] + (touch[0] - start[0]) * still, at[1] + (touch[1] - start[1]) * still]
}
/** Where the middle of a paddle is: at its last hit, then with the ball for a while, and in time at its next one. */
function reach(c: Court, rally: Rally, side: 0 | 1, t: number): [y: number, ago: number] {
  const mine = rally.shots.filter((shot) => shot.side === side)
  const { shot: last, ago } = rally.lately(t, RALLY.length).find(({ shot }) => shot.side === side)!
  const next = mine[(mine.indexOf(last) + 1) % mine.length]
  // The ball is off its middle, further in than out.
  const hold = ({ from: [, y] }: Shot) => y + c.long * (y < c.arch.y ? 0.16 : -0.24)
  const home = c.arch.y - c.long * 0.5
  const follow = home + clamp((spot(c, rally, t)[1] - home) * 0.45, -c.long * 0.6, c.long * 0.4)
  const q = ago / wrap(next.start - last.start, rally.long)
  return [lerp(lerp(hold(last), follow, ease(q / 0.4)), hold(next), ease((q - 0.42) / 0.57)), ago]
}

/** Around 0 0, as large as 1. A tower as they stand by lakes in Ireland, round and with a pointed roof. */
const TOWER: Point[][] = [[[-0.1, 0], [-0.075, -0.8], [-0.092, -0.8], [0, -1], [0.092, -0.8], [0.075, -0.8], [0.1, 0]]]
/** Three stones with a fourth one on top. */
const DOLMEN: Point[][] = [
  ...[[-0.42, 0.16, 0.6, 0.05], [0.02, 0.14, 0.5, -0.03], [0.42, 0.18, 0.52, -0.06]].map(([x, w, h, lean]): Point[] => [[x - w, 0], [x - w * 0.7 + lean, -h], [x + w * 0.7 + lean, -h], [x + w, 0]]),
  [[-0.78, -0.62], [-0.5, -0.84], [0.6, -0.68], [0.74, -0.48], [-0.7, -0.54]],
]
/** Four leaves among the stars. */
function clover(g: G, x: number, y: number, s: number) {
  const [color, root, end]: [string, Point, Point] = ['rgba(190, 255, 215, .3)', [x, y], [x + s * 0.3, y + s * 1.35]]
  const leaves = [0, 1, 2, 3].map((leaf) => [[0.66, -0.66], [1, -0.36], [0.78, 0], [1, 0.36], [0.66, 0.66]].map(([out, off]): Point => {
    const a = leaf * (Math.PI / 2) + Math.PI / 4 + off
    return [x + Math.cos(a) * out * s, y + Math.sin(a) * out * s]
  }))
  line(g, [...leaves.flatMap((leaf) => [root, ...leaf]), root], color, 1)
  bow(g, root, [x + s * 0.02, y + s * 0.8], end, color, 1)
  for (const [i, star] of [...leaves.flat(), root, end].entries()) glow(g, ...star, s * (0.1 + 0.07 * chance(i)), '#e9fff0', 1)
}

/** The rainbow on its own, to mirror it in the lake. */
let mirror = sheet(1, 1)
export const moonbow: Scene = {
  still: 0.85,
  back(g, v) {
    const { w, h, tall } = v
    const arch = archOf(v)
    const { x, y, a, b, thick } = arch
    const at = clamp(y / h, 0.2, 0.9)
    fill(g, v, [[0, '#010d10'], [at * 0.45, '#04282a'], [at * 0.85, '#0c5a4a'], [at, '#2c9a72'], [at, '#0f5f4c'], [Math.min(1, at + 0.12), '#073a34'], [1, '#021513']])
    stars(g, { w, h: y * 0.8 }, tall ? 90 : 260, '#eafff2')
    clover(g, w * (tall ? 0.91 : 0.915), y * (tall ? 0.38 : 0.36), tall ? 20 : 46)
    // Inside a rainbow the sky is brighter.
    g.beginPath()
    g.ellipse(x, y, a - thick, b - thick, 0, Math.PI, TAU)
    g.fillStyle = spread(g, x, y, 0, x, y, a, [[0, 'rgba(120, 255, 200, .3)'], [1, 'rgba(90, 220, 180, .06)']])
    g.fill()
    const aboveLake = (draw: () => void) => apart(g, () => {
      g.beginPath()
      g.rect(0, 0, w, y)
      g.clip()
      draw()
    })
    const m = tall ? 0.42 : clamp(h / 900, 0.6, 1.2)
    const hill = (high: number, seed: number) => (k: number) => y - m * high * (0.42 + 0.34 * Math.sin(k * 5.2 + seed) + 0.2 * Math.sin(k * 11 + seed * 2) + (Math.abs(k - 0.5) * 2) ** 2 * 0.55)
    const near = hill(46, 2.2)
    const NEAR = '#08372c'
    const stand = (shapes: Point[][], k: number, s: number) => shapes.forEach((points) => shape(g, points.map(([dx, dy]) => [k * w + dx * s * m, near(k) + 4 + dy * s * m]), NEAR))
    aboveLake(() => {
      land(g, v, '#1c7a5c', hill(128, 1.2))
      land(g, v, '#115944', hill(84, 4))
      land(g, v, NEAR, near)
    })
    stand(TOWER, tall ? 0.93 : 0.935, 118)
    stand(DOLMEN, tall ? 0.09 : 0.075, 34)
    aboveLake(() => {
      shine(g, () => { for (let i = 0; i <= 26; i++) glow(g, ...on(arch, i / 26, 0.5), thick * 2.6, '#7dffd0', 0.13) })
      band(g, arch)
    })
    mirror = sheet(Math.ceil(2 * a + 4), Math.ceil(b + 4), (s) => band(s, { x: a + 2, y: b + 2, a, b, thick }))
    // The far shore.
    g.fillStyle = 'rgba(190, 255, 220, .5)'
    g.fillRect(0, y - 0.5, w, 1.2)
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const c = courtOf(v)
    const { arch: { x, y, a, b, thick }, arch, long } = c
    const rally = rallyOf(c)
    // The lake moves, and the rainbow in it.
    const step = 3
    for (let d = 0; d < Math.min(b, h - y); d += step) {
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
    // What can be read is on the lake.
    const words = ['.twist', '.win', '.act'].map(v.box)
    const [left, top] = [Math.min(...words.map((o) => o.x)), Math.min(...words.map((o) => o.y))]
    shade(g, { x: left, y: top, w: Math.max(...words.map((o) => o.x + o.w)) - left, h: Math.max(...words.map((o) => o.y + o.h)) - top }, '#032a25', tall ? 0.62 : 0.75, tall ? 50 : 70)
    g.lineCap = 'butt'
    // Out of the way of the ball.
    boat(g, w * (tall ? 0.42 : 0.1) + 14 * Math.sin(t * 0.07), h - (tall ? 50 : 34), tall ? 30 : clamp(w * 0.022, 18, 36), t)

    const past = rally.lately(t, 4)
    const [now] = past
    const color = now.shot.rides && now.ago > now.shot.on ? hex(now.shot.lane) : '#ffd75e'
    // The colour that it rides on lights up behind it.
    shine(g, () => {
      for (const { shot, ago } of past) {
        if (!shot.rides) continue
        const time = shot.off - shot.on
        const end = ridden(shot, clamp((ago - shot.on) / time))
        for (let i = 0; i < 90 && i / 90 <= end; i++) {
          // When it was there, the other way round from how far it was.
          const q = shot.way === 'near' ? (Math.sqrt(1 + (KICK ** 2 - 1) * (i / 90)) - 1) / (KICK - 1) : i / 90
          const lit = Math.max(0, 1 - (ago - shot.on - q * time) / 1.6) ** 1.6
          if (lit < 0.02) continue
          const part = [i, i + 1].map((k) => on(arch, shot.foot ? 1 - k / 90 : k / 90, shot.lane))
          for (const [wide, alpha] of [[0.34, 0.35], [0.12, 0.9]]) line(g, part, tint(shot.lane, alpha * lit), thick * wide)
        }
      }
    })
    for (const foot of [0, 1]) ring(g, on(arch, foot, 0.5), c.ring, Math.max(...past.map(({ shot, ago }) => {
      const since = shot.rides ? ago - (foot === shot.foot ? shot.on : shot.off) : 0
      return Math.exp(-since * 2.5) * ease(since * 9)
    })))
    // Where it touched the lake: rings on the water, and after a shot of this player the reward.
    for (const { shot, ago } of past) {
      const gone = ago - shot.on
      if (shot.way !== 'water' || gone < 0 || gone > 2.6) continue
      const [px, py] = shot.touch
      for (let i = 0; i < 3; i++) {
        const q = gone / 1.8 - i * 0.16
        if (q > 0 && q < 1) ellipse(g, px, py, long * 0.95 * q, long * 0.17 * q, `rgba(214, 255, 232, ${0.7 * (1 - q)})`, 1.6)
      }
      if (shot.side) continue
      const open = (Math.PI / 2) * (1 - (1 - clamp(gone / 0.5)) ** 3)
      const fade = 1 - ease(gone - 1.5)
      for (const [up, alpha, flat] of [[-Math.PI / 2, 1, 1], [Math.PI / 2, 0.4, 0.3]]) for (let i = 0; i < 7; i++) {
        const r = long * 0.6 * (0.52 + i * 0.066)
        ellipse(g, px, py, r, r * flat, tint(i / 6, 0.95 * alpha * fade), long * 0.6 * 0.068, up - open, up + open)
      }
    }
    trail(g, along(39, (k) => spot(c, rally, t - 0.5 * (1 - k))), long * 0.13, color, 0.95)
    ball(g, ...spot(c, rally, t), c.size, color)
    for (const side of [0, 1] as const) {
      const [py, ago] = reach(c, rally, side, t)
      paddle(g, c.x[side], py, long, false, side ? '#ffb35e' : '#7fd0ff', Math.exp(-ago * 5))
    }
  },
}

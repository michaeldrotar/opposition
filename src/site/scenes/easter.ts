import { BIRD, EGG, SHELLS, WINGS } from '../../art/easter'
import { randoms } from '../../core/sim'
import { along, apart, at, ball, between, bow, chance, clamp, dot, ease, from, glow, lerp, line, outline, oval, paddle, shape, shift, shine, spread, stars, TAU, trail, wrap, type Box, type G, type Point, type Scene, type View } from './pen'

/* Starlings: the whole screen is the shell of a starling’s egg, which is blue and has speckles. It has broken open, and in the sky behind it a point is played: the ball bounces off the eggs until starlings hatch. */

const INK = '#0d4353'
const PALE = '#f3fffa'
const PETALS = ['#ffd3e2', '#fff1f5', '#ffb3cb']

/** The edge of the hole in the sky, and that of the shell around it. The hole is jagged, and wide enough for a court. */
function holeOf({ box, tall }: View) {
  const { x, y, w, h } = box('.hole')
  const n = tall ? 30 : 38
  const round = (out: (i: number) => number) => Array.from({ length: n }, (_, i): Point => {
    const a = ((i + 0.35 * (chance(i + 3) - 0.5)) / n) * TAU
    // Between a circle and a box. On a wide screen it leans, to leave room for the name.
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const r = (Math.abs(c) ** 3.4 + Math.abs(s) ** 3.4) ** (-1 / 3.4)
    const [px, py] = [c * r * (w / 2 + out(i)), s * r * (h / 2 + out(i))]
    const lean = tall ? 0 : -py * 0.13 * clamp(0.5 - px / w)
    return [x + w / 2 + px + lean, y + h / 2 + py]
  })
  const tooth = (i: number) => (i % 2 ? 0 : -(tall ? 11 : 30) * (0.55 + 0.6 * chance(i)))
  return { edge: round(tooth), rim: round((i) => tooth(i) + (tall ? 4 : 9) * (0.7 + 0.9 * chance(i + 60))) }
}
/** All that is not in there. */
function around(g: G, { w, h }: View, hole: Point[]) {
  outline(g, hole, true)
  g.rect(0, 0, w, h)
}

/* The point that is played, over and over: from the middle to paddle 0 or 1 at some height, or off one of the eggs, and past the rival in the end. On its way the ball stays clear of all other eggs, in a hole of any shape. */

/** Where on the court each egg is, and how it is painted. */
const LAID: { on: Point; n: number }[] = [
  { on: [0.28, -0.72], n: 1 },
  { on: [0.76, 0.64], n: 2 },
  { on: [0.71, -0.41], n: 0 },
  { on: [0.24, 0.72], n: 3 },
]
/** An egg, or how far along the court and how far across. */
const POINT: (number | Point)[] = [
  [0.5, 0], [0, -0.12], 2, [1, 0.02], 1, [0, 0.01], 2, [1, -0.17], 3,
  [0, 0.36], 0, [1, 0.03], [0, -0.18], 1, [1, -0.45], 3, [0, 0.31], [1.13, -0.78],
]
/** Seconds that the ball takes across the court, and that the court rests between two points. */
const CROSS = 1.55
const REST = 2
/** Seconds that a starling takes to the paddle. */
const FLIGHT = 0.9

interface Step { t: number; at: Point; stop: number | Point }
/** Where everything is in this hole, and when the ball gets there. */
function playIn({ tall }: View, hole: Box) {
  const [side, above] = tall ? [42, 40] : [hole.w * 0.15, hole.h * 0.13]
  const lean = tall ? 0 : hole.h * 0.025
  const place = ([u, across]: Point): Point => [lerp(hole.x + side, hole.x + hole.w - side, u) - across * lean * (1 - u), hole.y + hole.h / 2 + across * (hole.h / 2 - above)]
  const size = Math.min((hole.w - 2 * side) * 0.082, hole.h * 0.105)
  const flat = POINT.map((stop) => place(typeof stop === 'number' ? LAID[stop].on : stop))
  let t = 0.9
  const steps: Step[] = []
  POINT.forEach((stop, i) => {
    let touch = flat[i]
    // A ball leaves an egg at the angle at which it came: it touches it halfway between the two directions.
    if (typeof stop === 'number') for (let k = 0; k < 12; k++) {
      const [a, b] = [flat[i - 1], flat[i + 1]].map(([x, y]) => Math.atan2(y - touch[1], x - touch[0]))
      const [nx, ny] = [Math.cos(a) + Math.cos(b), Math.sin(a) + Math.sin(b)]
      const far = (size * 1.12) / (Math.hypot(nx, ny) || 1)
      touch = [flat[i][0] + nx * far, flat[i][1] + ny * far]
    }
    if (i) t += (Math.hypot(touch[0] - steps[i - 1].at[0], touch[1] - steps[i - 1].at[1]) * CROSS) / (hole.w - 2 * side)
    steps.push({ t, at: touch, stop })
  })
  const ballAt = (time: number): Point => {
    const i = clamp(steps.findLastIndex((step) => step.t <= time), 0, steps.length - 2)
    return between(steps[i].at, steps[i + 1].at, clamp((time - steps[i].t) / (steps[i + 1].t - steps[i].t)))
  }
  return { place, size, long: tall ? hole.h * 0.26 : clamp(hole.h * 0.21, 80, 170), steps, end: t, ballAt }
}

const paths = new Map<string, Path2D>()
const path = (d: string) => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d)!

const CRACK: Point[] = [[-0.88, -0.06], [-0.6, -0.36], [-0.32, 0.02], [0, -0.38], [0.28, 0], [0.56, -0.32], [0.89, -0.02]]
/** Painted, and with a light side, like a small planet. `turn` moves what is painted on it around. */
function egg(g: G, x: number, y: number, r: number, tilt: number, turn: number, n: number, crack: number) {
  const { shell, paint, also, how } = SHELLS[n]
  shine(g, () => glow(g, x, y, r * 2.1, shell, 0.5))
  at(g, x, y, tilt, [r, r], () => {
    /** Around the egg at this height, bent like what is painted on something round. */
    const round = (high: number, a: number): Point => [Math.sin(a), high + 0.16 * Math.cos(a)]
    const band = (high: number, wide: number, color: string, zig = 0) => line(g, along(48, (k) => {
      const a = (k - 0.5) * Math.PI
      return round(high + zig * (Math.abs(wrap(((a + turn) * 7) / Math.PI, 2) - 1) * 2 - 1), a)
    }), color, wide)
    const dots = (high: number, many: number, size: number, color: string) => {
      for (let i = 0; i < many; i++) {
        const a = wrap(turn + (i * TAU) / many, TAU) - Math.PI
        if (Math.abs(a) < 1.5) oval(g, ...round(high, a), size * Math.cos(a), size, 0, color)
      }
    }
    g.lineJoin = g.lineCap = 'round'
    apart(g, () => {
      g.clip(path(EGG))
      g.fillStyle = shell
      g.fillRect(-2, -2, 4, 4)
      if (how === 'zigzag') { band(-0.1, 0.11, paint, 0.13); band(-0.68, 0.09, also); band(0.42, 0.1, also) }
      if (how === 'dots') { dots(-0.6, 9, 0.11, paint); dots(-0.14, 10, 0.13, also); dots(0.36, 10, 0.12, paint) }
      if (how === 'bands') { band(-0.62, 0.1, paint); band(-0.12, 0.27, also); band(0.4, 0.1, paint); dots(-0.12, 11, 0.075, paint) }
      g.fillStyle = spread(g, -0.32, -0.42, 0.1, -0.1, -0.1, 1.35, [[0, 'rgba(255,255,255,.5)'], [0.3, 'rgba(255,255,255,0)'], [0.62, 'rgba(50,10,90,0)'], [1, 'rgba(45,8,85,.72)']])
      g.fillRect(-2, -2, 4, 4)
    })
    g.globalAlpha = crack
    outline(g, CRACK)
    g.moveTo(0, -0.38)
    g.lineTo(0.16, -0.7)
    for (const [color, wide] of [['#3b1650', 0.2], ['#fff2ae', 0.085]] as const) {
      g.strokeStyle = color
      g.lineWidth = wide
      g.stroke()
    }
  })
}

/** `s` is how long it is, `face` 1 to the right and −1 to the left, and `flap` from −1 to 1. */
function bird(g: G, x: number, y: number, s: number, face: number, tilt: number, flap: number) {
  at(g, x, y, tilt, [(s / 110) * face, s / 110], () => {
    const part = (d: string, color: string) => { g.fillStyle = color; g.fill(path(d)) }
    const feather = (d: string, color: string) => at(g, 0, 4 * flap - 4, 0, [1, flap], () => part(d, color))
    feather(WINGS[0], '#e8a94f')
    part(BIRD, '#fff4d6')
    part('M50-5L35-10L36-2Z', '#ff8a2c')
    dot(g, 26, -11, 3, '#2a1340')
    feather(WINGS[1], '#ffd27a')
  })
}

function blossom(g: G, x: number, y: number, r: number, turn: number) {
  const ring = (off: number, out: number, draw: (x: number, y: number, a: number, i: number) => void) => {
    for (let i = 0; i < 5; i++) { const a = turn + ((i + off) * TAU) / 5; draw(x + Math.cos(a) * r * out, y + Math.sin(a) * r * out, a, i) }
  }
  ring(0, 0.55, (px, py, a, i) => oval(g, px, py, r * 0.56, r * 0.42, a, PETALS[i % 2]))
  dot(g, x, y, r * 0.2, '#e24b7c')
  ring(0.5, 0.32, (px, py) => dot(g, px, py, r * 0.07, '#ffc83a'))
}
/** A twig in bloom that reaches from the edge over the shell and into the hole. */
function twig(g: G, x: number, y: number, angle: number, long: number, thick: number, seed: number) {
  const [c, s] = [Math.cos(angle) * long, Math.sin(angle) * long]
  g.lineCap = 'round'
  bow(g, [x, y], [x + c * 0.5 + s * 0.12, y + s * 0.5 - c * 0.12], [x + c, y + s], '#4a2438', thick)
  for (let i = 0; i < 3; i++) {
    const k = 0.35 + i * 0.27
    if (thick > 3) twig(g, x + c * k + s * 0.05, y + s * k - c * 0.05, angle + (i % 2 ? 0.75 : -0.7) + 0.3 * (chance(seed + i) - 0.5), long * (0.52 - i * 0.07), thick * 0.5, seed * 2 + i + 1)
  }
  for (let i = 0; i < 3; i++) {
    const k = 0.45 + i * 0.27
    blossom(g, x + c * k + (chance(seed + i * 3) - 0.5) * 16, y + s * k + (chance(seed + i * 5) - 0.5) * 16, long * 0.02 + 8 + 5 * chance(seed + i), seed + i)
  }
}
/** A flock that bends and folds on its way over the sky. */
function flock(g: G, hole: Box, t: number, tall: boolean, color: string) {
  const [mx, my] = [hole.x + hole.w * (0.74 + 0.2 * Math.sin(t * 0.13 + 0.4)), hole.y + hole.h * (0.2 + 0.05 * Math.sin(t * 0.23))]
  g.beginPath()
  for (let i = 0; i < (tall ? 240 : 620); i++) {
    // Where it is along the flock, and how far from its middle there.
    const k = ((chance(i) + t * 0.012) % 1) * 2 - 1
    const off = (chance(i + 300) + chance(i + 900) - 1) * (0.25 + 0.75 * Math.sin(k * 2.6 + t * 0.37) ** 2) * (1 - k * k * 0.8)
    const x = mx + k * hole.w * 0.3 + off * hole.w * 0.05
    const y = my + Math.sin(k * 3.1 + t * 0.31) * hole.h * 0.085 + off * hole.h * 0.13
    const s = (tall ? 1.3 : 2.5) * (0.7 + 0.7 * chance(i + 40))
    const wing = Math.sin(t * 9 + i * 1.7) * s * 0.7
    g.moveTo(x - s * 1.4, y - wing)
    g.quadraticCurveTo(x - s * 0.4, y - s * 0.4, x, y + s * 0.2)
    g.quadraticCurveTo(x + s * 0.4, y - s * 0.4, x + s * 1.4, y - wing)
    g.quadraticCurveTo(x + s * 0.4, y + s * 0.4, x, y + s * 0.9)
    g.quadraticCurveTo(x - s * 0.4, y + s * 0.4, x - s * 1.4, y - wing)
  }
  g.fillStyle = color
  g.fill()
}
const PIECE: Point[] = [[-1, -0.5], [-0.3, -0.9], [0.4, -0.6], [1, -0.7], [0.7, 0.4], [0.1, 0.1], [-0.4, 0.7]]
/** An egg that opened `ago` seconds ago. */
function hatch(g: G, x: number, y: number, size: number, ago: number, i: number) {
  const { shell, paint, also } = SHELLS[LAID[i].n]
  const k = ago / 1.3
  if (k > 1) return
  shine(g, () => glow(g, x, y, size * 2.6, '#ffe28a', 0.8 * clamp(ago * 8) * (1 - k)))
  for (let j = 0; j < 13; j++) {
    const a = (j * TAU) / 13 + chance(j + i)
    const far = size * (0.55 + (1 - (1 - k) ** 2) * (1.1 + 1.3 * chance(j * 3 + i)))
    const r = size * (0.2 + 0.22 * chance(j + 9))
    at(g, x + Math.cos(a) * far, y + Math.sin(a) * far + ago * ago * size * 0.5, a + ago * (j % 2 ? 4 : -4), [r, r], () => {
      g.globalAlpha = clamp((1.3 - ago) * 2.2)
      shape(g, PIECE, [shell, shell, paint, shell, also][j % 5])
    })
  }
}

export const easter: Scene = {
  still: 5.35,
  top: '6, 44, 58',
  back(g, v) {
    const { w, h, tall } = v
    const hole = v.box('.hole')
    const { edge, rim } = holeOf(v)
    // The sky first: a morning in spring, with a sun like the yolk.
    g.fillStyle = shift(g, [0, hole.y], [0, hole.y + hole.h], [[0, '#1d0f52'], [0.4, '#5a2a94'], [0.72, '#c4539a'], [1, '#ff9f7a']])
    g.fillRect(hole.x - 40, hole.y - 40, hole.w + 80, hole.h + 80)
    apart(g, () => {
      g.beginPath()
      g.rect(hole.x, hole.y, hole.w, hole.h * 0.7)
      g.clip()
      stars(g, v, tall ? 260 : 620)
    })
    const dice = randoms(8)
    const [sx, sy, sr] = [hole.x + hole.w * 0.56, hole.y + hole.h * 0.985, hole.h * 0.2]
    shine(g, () => {
      for (let i = 0; i < 26; i++) glow(g, hole.x + dice() * hole.w, hole.y + hole.h * (0.05 + 0.55 * dice()), hole.h * (0.16 + 0.2 * dice()), ['#7a5cff', '#ff7ac0', '#4fc3ff'][i % 3], 0.13)
      glow(g, sx, sy, sr * 5, '#ffb054', 0.75)
      glow(g, sx, sy, sr * 2.6, '#ffd97a', 0.8)
    })
    dot(g, sx, sy, sr, spread(g, sx - sr * 0.3, sy - sr * 0.45, 0, sx, sy, sr, [[0, '#fff3b8'], [0.45, '#ffd24a'], [1, '#ffa62b']]))

    // Then the shell around the hole.
    apart(g, () => {
      g.shadowColor = 'rgba(12, 4, 40, .75)'
      g.shadowBlur = tall ? 16 : 36
      g.shadowOffsetY = tall ? 4 : 10
      g.fillStyle = PALE
      around(g, v, edge)
      g.fill('evenodd')
    })
    g.fillStyle = spread(g, w * (tall ? 0.4 : 0.22), h * (tall ? 0.72 : 0.5), 0, w * (tall ? 0.45 : 0.36), h * (tall ? 0.66 : 0.5), Math.hypot(w, h) * (tall ? 0.62 : 0.6), [[0, '#d3f7f1'], [0.45, '#a9e8e5'], [0.78, '#6cc7cd'], [1, '#2f8d9c']])
    around(g, v, rim)
    g.fill('evenodd')
    apart(g, () => {
      g.clip('evenodd')
      // Speckles, but no large ones behind the words.
      const words = v.box('.words')
      for (let i = 0; i < (tall ? 210 : 620); i++) {
        const [x, y, big] = [dice() * w, dice() * h, dice() ** 4]
        const near = x > words.x && x < words.x + words.w * (tall ? 1 : 0.94) && y > words.y - 10 && y < words.y + words.h + 10
        const r = (tall ? 0.8 : 1.1) + big * (near ? 1.4 : tall ? 5 : 9)
        g.globalAlpha = near ? 0.16 : 0.3 + 0.35 * dice()
        oval(g, x, y, r, r * (0.6 + 0.4 * dice()), dice() * 3, i % 3 ? '#1c6675' : '#7a4a52')
      }
      // Cracks run from the points of the hole into the shell.
      g.lineJoin = g.lineCap = 'round'
      g.globalAlpha = 0.75
      rim.forEach(([x, y], i) => {
        if (i % 2 === 0 || chance(i + 20) < 0.35) return
        const way = Math.atan2(y - hole.y - hole.h / 2, x - hole.x - hole.w / 2)
        const long = (tall ? 26 : 110) * (0.4 + chance(i + 8))
        const points = Array.from({ length: 6 }, (_, k): Point => {
          const off = k && (k % 2 ? 1 : -1) * long * 0.07 * (0.5 + chance(i * 9 + k))
          return [x + Math.cos(way) * (long * k) / 5 - Math.sin(way) * off, y + Math.sin(way) * (long * k) / 5 + Math.cos(way) * off]
        })
        for (let k = 0; k < 5; k++) for (const [color, wide, off] of [[PALE, 1.2, 1.2], [INK, 2.4, 0]] as const) line(g, points.slice(k, k + 2).map(([px, py]) => [px + off, py + off]), color, (wide * (5 - k)) / 5)
      })
    })
  },
  front(g, v, time) {
    const { w, h, tall } = v
    const hole = v.box('.hole')
    const { edge } = holeOf(v)
    const { place, size, long, steps, end, ballAt } = playIn(v, hole)
    const round = end + REST
    const t = wrap(time, round)
    const so = steps.filter((step) => step.t <= t)
    /** When each egg was hit. */
    const hits = LAID.map((_, i) => so.filter(({ stop }) => stop === i).map((step) => step.t))
    /** Each starling goes to whoever hit its egg for the second time. */
    const born = so.flatMap(({ stop, t }, i) => (typeof stop === 'number' && hits[stop][1] === t ? [{ egg: stop, t, who: (steps[i - 1].stop as Point)[0] }] : []))
    const s = tall ? 25 : clamp(long * 0.36, 34, 58)
    let pet: Point = [0, 0]

    g.save()
    outline(g, edge, true)
    g.clip()
    // The flock is light in front of the dark, and dark in front of the shell.
    g.globalAlpha = 0.62
    flock(g, hole, time, tall, '#ffe9c2')
    g.globalAlpha = 1
    LAID.forEach(({ on, n }, i) => {
      const [x, y] = place(on)
      const ago = t - (hits[i].at(-1) ?? t - 9)
      if (hits[i].length > 1) return hatch(g, x, y, size, ago, i)
      // Those that hatched are there again for the next point.
      const again = i ? ease(t / 0.8) : 1
      const shake = 0.2 * Math.exp(-ago * 5) * Math.sin(ago * 34)
      if (again > 0.02) egg(g, x, y + 3 * Math.sin(time * 0.9 + i), size * again, (i % 2 ? 0.2 : -0.2) + 0.05 * Math.sin(time * 0.8 + i * 2) + shake, time * 0.4 + i, n, hits[i].length ? clamp(ago * 12) * clamp((round - t) * 2) : 0)
    })

    // The ball, which leaves at the end of the point.
    const start = Math.max(steps[0].t, t - 0.36)
    if (t < end + 0.36 && t > steps[0].t) trail(g, along(29, (k) => ballAt(lerp(start, t, k))), long * 0.13, '#fff0c0')
    if (t >= 0.35 && t < end) ball(g, ...ballAt(t), long * 0.066 * ease((t - 0.35) * 3), '#ffe08a')

    // Both paddles, each longer by the starlings that it has. They fly off before the next point.
    for (const side of [0, 1]) {
      const mine = steps.filter(({ stop }) => typeof stop !== 'number' && stop[0] === side)
      const last = mine.findLast((step) => step.t <= t)
      const next = mine.find((step) => step.t > t) ?? (side && t < end ? { at: place([1, -0.2]), t: end } : { at: place([side, 0]), t: round })
      const since = last?.t ?? 0
      const [x, y] = between(last?.at ?? place([side, 0]), next.at, ease((t - since - 0.15) / Math.max(0.3, (next.t - since) * 0.75)))
      const own = born.filter(({ who }) => who === side)
      const gone = ease((t - end - 0.8) / 0.8)
      const reach = long * (1 + 0.24 * (1 - gone) * own.reduce((sum, one) => sum + ease((t - one.t - FLIGHT * 0.8) / 0.4), 0))
      const out = side ? 1 : -1
      const px = x + out * long * 0.13
      paddle(g, px, y, reach, false, side ? '#ff9a6b' : '#7fc4ff', last ? Math.exp(-(t - since) * 5) : 0)
      own.forEach((one, i) => {
        const seat: Point = [px + out * s * 0.5, y + (i % 2 ? 1 : -1) * reach * 0.36]
        const q = (t - one.t) / FLIGHT
        if (gone) return bird(g, seat[0] + out * gone * hole.w * 0.12, seat[1] - gone * hole.h * 0.4, s, out, -out * 0.4, Math.sin(time * 24 + i))
        if (q >= 1) return bird(g, ...seat, s, -out, 0, 0.35 + 0.12 * Math.sin(time * 7 + i))
        const e = ease(q)
        const high = Math.sin(e * Math.PI)
        const nest = place(LAID[one.egg].on)
        const [bx, by] = between(nest, seat, e)
        bird(g, bx, by - high * hole.h * 0.1, s * (1 + 0.7 * high), Math.sign(seat[0] - nest[0]), 0, Math.sin(time * 26))
      })
      if (!side) pet = [px, y - reach / 2]
    }
    g.restore()

    // In front of the shell: the companion, the flock where it leaves the sky, the twig and what falls.
    apart(g, () => {
      around(g, v, edge)
      g.clip('evenodd')
      g.globalAlpha = 0.55
      flock(g, hole, time, tall, INK)
    })
    // The reward: a larger one follows this player's paddle, and flies a loop with every point.
    const joy = clamp((t - end) / 1.5)
    const turn = ease(joy) * TAU * 2
    const wide = Math.sin(joy * Math.PI) * s * 0.9
    const [bx, by] = [pet[0] - s * 0.15 + Math.sin(turn) * wide, pet[1] - s * 0.75 - (1 - Math.cos(turn)) * wide * 0.7 + 3 * Math.sin(time * 2.4)]
    for (let i = 0; i < 7; i++) {
      const q = (time * 0.55 + i * 0.618) % 1
      glow(g, bx - s * (0.35 + 0.5 * q), by + s * (0.1 + 0.75 * q) + (chance(i) - 0.5) * s * 0.5, s * 0.17 * (1 - q * 0.5), '#ffe08a', Math.sin(q * Math.PI))
    }
    bird(g, bx, by, s * 1.35, 1, -0.12, Math.sin(time * (joy > 0 && joy < 1 ? 24 : 13)))
    const sway = 0.012 * Math.sin(time * 0.6)
    if (tall) twig(g, w + 6, hole.y + hole.h + 16, Math.PI + 0.42 + sway, 80, 5, 3)
    else twig(g, w + 10, h + 6, Math.PI + 0.5 + sway, clamp(w * 0.2, 170, 320), 11, 3)
    const words = { ...v.box('.words'), x: 0, w: v.box('.words').x + v.box('.words').w * (tall ? 1 : 0.92) }
    for (let i = 0; i < (tall ? 14 : 30); i++) {
      const fall = (chance(i) + time * (0.022 + 0.02 * chance(i + 30))) % 1
      const x = wrap(chance(i + 99) - fall * 0.22 + 0.02 * Math.sin(time * 0.8 + i), 1) * w
      const y = fall * (h + 40) - 20
      if (x > words.w || from(words, x, y) > 14) at(g, x, y, time * (0.5 + 0.5 * chance(i)) + i, [1, 0.45 + 0.55 * Math.abs(Math.sin(time * 1.1 + i))], () => oval(g, 0, 0, tall ? 4.5 : 7, tall ? 3 : 4.6, 0, PETALS[i % 3]))
    }
  },
}

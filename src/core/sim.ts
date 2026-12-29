import { customOf, moot, readOptions } from './custom'

/**
 * One match. The same seed and the same inputs always play out the same way, in
 * every browser: that is what makes a replay a list of inputs. So nothing in here
 * may use Math.random, the clock, or a Math function that browsers round
 * differently (sin, cos, exp, hypot, pow).
 *
 * `x` runs from player 0 (−1) to player 1 (+1); `y` runs across, from −W to W.
 */
export const TICK = 1 / 60
/** Raise this whenever the same inputs would play out differently. Only players with the same rules meet, and ranked matches are checked with them. */
export const RULES = 2
export const W = 0.6
export const FACE = 0.96
export const HALF = 0.1
/** How far a paddle's middle can go. */
export const LIM = W - 0.02 - HALF
export const WALK = 0.46
export const DASH = 2.3
/** How far a rested paddle can walk before it tires, by the standard rules. */
const REACH = 0.6
/** Seconds after a burst in which a hit still counts as boosted. */
const HOT = 0.15
const BASE = 0.95
const WALL = W - 0.02
/** How strongly a well pulls, and for how many ticks. */
const PULL = 0.22
const WELL = 600
/** The most a ball grows. */
const BIGGEST = 0.12
/** How much smaller a meteor is than a ball, how fast it falls and how fast it goes back. */
const METEOR = { r: -0.005, fall: 0.7, back: 0.75 }
/** The same for the Perseids, which cross the whole court. */
const PERSEID = { r: -0.004, fall: 1.35, back: 0.8 }
/** The moon's size, and how far it goes in a second. */
export const MOON = 0.21
const ORBIT = 0.15
/** Snow lies in squares of this size. It takes this many ticks to get as deep as it gets, and then takes this much of a ball's speed. */
export const DRIFTS = { cols: 20, rows: 12, size: 0.1 }
const SETTLE = 60 * 20
const DRAG = 0.45
/** How far the centre line drifts, and the seconds it takes to go to both sides and back. */
const DRIFT = 0.42
const TIDE = 14

export type ShotKind = 'set' | 'curl' | 'cut' | 'comet' | 'stall'
export type MoteKind = 'quicken' | 'split' | 'charge' | 'lantern' | 'well' | 'veil'
export const MOTES: MoteKind[] = ['quicken', 'split', 'charge', 'lantern', 'well', 'veil']

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** `bend` turns the flight towards the paddle's movement. `pace` is the speed at `q`, from 0 at the hitter to 1 at the receiver. */
export const SHOTS: Record<ShotKind, { name: string; bend: number; pace: (q: number) => number }> = {
  set: { name: 'Set', bend: 0, pace: () => 1 },
  curl: { name: 'Curl', bend: 0.42, pace: () => 1 },
  cut: { name: 'Cut', bend: -0.12, pace: (q) => 1.05 - 0.55 * smooth(0.2, 0.7, q) },
  comet: { name: 'Comet', bend: 0.5, pace: () => 1.85 },
  stall: { name: 'Stall', bend: -0.2, pace: (q) => 1.85 - 1.5 * smooth(0.42, 0.6, q) + 0.75 * smooth(0.72, 0.85, q) },
}

export interface Ball {
  /** Changes with every hit, and is the same for both players of an online match. */
  id: number
  x: number; y: number; dx: number; dy: number
  dir: 1 | -1
  kind: ShotKind
  bend: number
  quick: number
  /** Veiled: whoever it flies to can't see it once it is past the net. */
  dark: boolean
  /** How much bigger than usual it is. */
  r: number
  /** A meteor that nobody has hit yet. Missing it costs nothing. */
  loose: boolean
  /** Where it was a tick ago, for drawing between ticks. */
  px: number; py: number
}
export interface Mote { kind: MoteKind; x: number; y: number; age: number }
export interface Star { x: number; y: number }
/** Gravity where the centre line was when somebody took it, for `left` more ticks. */
export interface Well extends Star { left: number }
/** When a ball last went through every square of the court, and what time it is, in ticks of play. */
export interface Snow { cleared: number[]; now: number }
/** What the rules of a match do to every flight: stars that bend it, no walls, gravity to one side, and snow that slows it. A new one replaces it, it never changes. */
export interface Sky { stars: Star[]; open: boolean; fall: number; snow: Snow | null }
const CLEAR: Sky = { stars: [], open: false, fall: 0, snow: null }
export interface Player {
  y: number; py: number; vel: number
  stamina: number; tired: boolean
  /** The burst is ready at 1. */
  charge: number
  /** Seconds of burst left, then seconds in which a hit still counts as boosted. */
  dash: number; hot: number; lean: 1 | -1
  /** Seconds a burst still waits for a direction. */
  armed: number
  held: boolean
  /** Hits that Quicken still speeds up, that Veil still hides, and that Lantern still lights the way to. */
  quick: number; veil: number; lantern: number
  past: number[]
}
/** `to` is where the paddle should go, in thousandths of the court. */
export interface Input { to: number; burst: boolean }

export type MatchEvent =
  | { type: 'hit'; who: 0 | 1; kind: ShotKind; x: number; y: number; rally: number }
  | { type: 'wall'; x: number; y: number }
  | { type: 'mote'; who: 0 | 1; kind: MoteKind; x: number; y: number }
  | { type: 'point'; who: 0 | 1; x: number; y: number }
  | { type: 'burst'; who: 0 | 1; y: number }
  | { type: 'serve' }
  | { type: 'over'; who: 0 | 1 }

/** The next number from a row of dice, whose place is a single integer. */
const advance = (dice: number) => (dice + 0x6d2b79f5) | 0
const roll = (dice: number) => {
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function randoms(seed: number) {
  let dice = seed | 0
  return () => roll((dice = advance(dice)))
}

/** Sine and cosine for angles below a quarter turn. */
const sin = (a: number) => { const s = a * a; return a * (1 - (s / 6) * (1 - (s / 20) * (1 - (s / 42) * (1 - s / 72)))) }
const cos = (a: number) => { const s = a * a; return 1 - (s / 2) * (1 - (s / 12) * (1 - (s / 30) * (1 - s / 56))) }

/**
 * A ball leaves at an angle set only by `off`, the contact spot from −1 to 1. How it
 * flies from there depends only on the paddle's movement `m`: −1, 0 or 1.
 */
export function shoot(x: number, y: number, dir: 1 | -1, off: number, kind: ShotKind, m: number, quick = 1): Ball {
  const a = clamp(off, -1, 1) * 0.82
  return { id: 0, x, y, px: x, py: y, dx: cos(a) * dir, dy: sin(a), dir, kind, bend: SHOTS[kind].bend * m, quick, dark: false, r: 0, loose: false }
}

/** Only ever across the court, so that no ball turns back. */
const pull = (b: Ball, { x, y }: Star) => { b.dy += (PULL * TICK * (y - b.y)) / ((b.x - x) * (b.x - x) + (y - b.y) * (y - b.y) + 0.03) }

/** The square of the court that a ball is in. Counted from behind the ball, so that both players of an online match agree on it. */
function squareOf(b: Ball) {
  const { cols, rows, size } = DRIFTS
  const col = clamp(Math.floor((b.x * b.dir + 1) / size), 0, cols - 1)
  return clamp(Math.floor((b.y + W) / size), 0, rows - 1) * cols + (b.dir > 0 ? col : cols - 1 - col)
}
/** How deep the snow lies in a square, from 0 to 1. */
export const depthOf = ({ cleared, now }: Snow, square: number, ahead = 0) => Math.min(1, (now + ahead - cleared[square]) / SETTLE)

/** Move a ball by one tick. True if it touched a wall. `ahead`: how many ticks from now this is. */
export function fly(b: Ball, well: Well | null = null, sky = CLEAR, ahead = 0) {
  b.px = b.x
  b.py = b.y
  let v = BASE * b.quick * SHOTS[b.kind].pace((b.x * b.dir + 1) / 2)
  if (sky.snow) v *= 1 - DRAG * smooth(0.25, 1, depthOf(sky.snow, squareOf(b), ahead))
  b.dy += b.bend * TICK * Math.min(1.4, v)
  if (well) pull(b, well)
  for (const star of sky.stars) pull(b, star)
  if (sky.fall) b.dy += sky.fall * TICK
  b.x += b.dx * v * TICK
  b.y += b.dy * v * TICK
  if (sky.open) {
    // Out on one side, in on the other.
    const out = Math.abs(b.y) > W ? Math.sign(b.y) * 2 * W : 0
    b.y -= out
    b.py -= out
    return false
  }
  const wall = WALL - b.r
  if (Math.abs(b.y) <= wall) return false
  b.y = Math.sign(b.y) * (2 * wall - Math.abs(b.y))
  b.dy = -b.dy
  b.bend *= -0.5
  return true
}

/** Where a ball will arrive and when. Without `well`, or with `straight`, where it only looks as if it will. What the sky does to every ball is never a surprise. */
export function trace(ball: Ball, straight = false, path?: [number, number][], well: Well | null = null, sky = CLEAR) {
  const b = { ...ball }
  if (straight) b.bend = 0
  let n = 0
  while (b.x * b.dir < FACE - b.r && n < 600) {
    path?.push([b.x, b.y])
    n++
    fly(b, !straight && well && n < well.left ? well : null, sky, n)
  }
  path?.push([b.x, b.y])
  return { y: b.y, dy: b.dy, t: n * TICK }
}

/** Moving with the ball's drift bends it; moving against it adds backspin; a burst makes either stronger. */
export const shotFor = (m: number, dy: number, boosted: boolean): ShotKind =>
  !m ? 'set' : m * dy >= 0 ? (boosted ? 'comet' : 'curl') : boosted ? 'stall' : 'cut'

/** What a custom game changes, in numbers. Without changes, these are the standard rules. */
function termsOf(custom: string) {
  const o = readOptions(custom)
  const idle: string[] = moot(o)
  const together = o.mode === 'together'
  const half = HALF * { small: 0.6, normal: 1, large: 1.6 }[o.size]
  return {
    /** The two players share one rally, and a ball that gets past either of them ends it. `rally` is what they have reached. */
    together,
    /** Together starts gently: paddles are this much longer, and shrink to the normal size over so many hits. */
    long: together ? 1.25 : 0,
    shrink: 50,
    /** Half of a paddle, and how far its middle can go. */
    half,
    lim: o.size === 'normal' ? LIM : W - 0.02 - half,
    /** How fast a paddle goes without a burst. `Infinity` takes it to the player's hand at once. */
    walk: { normal: WALK, fast: WALK * 2, free: Infinity }[o.paddle],
    tires: o.stamina !== 'off' && o.paddle !== 'free',
    /** How far a rested paddle can walk before it tires. */
    reach: o.stamina === 'half' ? REACH / 2 : REACH,
    /** Seconds until a burst is back. 0: there are none. */
    refill: { off: 0, normal: 11, double: 5.5, fast: 3 }[o.burst],
    /** Together has only those that help, and each helps both players. */
    motes: together ? (['charge', 'lantern'] as MoteKind[]) : MOTES.filter((kind) => o[kind] === 'normal' && !idle.includes(kind)),
    /** Seconds between two power-ups, and how many can wait on the court. */
    every: { rare: 12, normal: 5, often: 1.5 }[o.often],
    most: { rare: 1, normal: 2, often: 5 }[o.often],
    pace: together ? 0.6 : { slow: 0.7, normal: 1, fast: 1.35, faster: 1.7 }[o.ball],
    /** How much faster every hit of a rally makes the ball, and the most that adds up to. */
    gain: together ? 0.045 : { off: 0, normal: 0.015, fast: 0.04 }[o.rally],
    cap: together ? 5.6 : o.rally === 'fast' ? 0.8 : 0.45,
    balls: { normal: 1, 2: 2, 3: 3 }[o.balls],
    spin: { off: 0, normal: 1, wild: 2 }[o.spin],
    /** Only the ball gives light, so nothing marks where it lands. */
    night: o.light === 'ball',
    guide: o.guide === 'normal' && o.light !== 'ball',
    stars: o.stars === 'twin',
    fall: o.gravity === 'low' ? 0.3 : 0,
    open: o.walls === 'off',
    meteors: o.meteors === 'on' || o.event === 'perseids',
    /** They cross the whole court. */
    perseids: o.event === 'perseids',
    moon: o.event === 'eclipse',
    snow: o.event === 'snow',
    /** How much every hit adds to the ball. */
    grow: o.growth === 'grows' ? 0.012 : 0,
    drifts: o.net === 'drifts' && !idle.includes('net'),
    points: together ? 1 : o.points === 'normal' ? 0 : Number(o.points),
    /** Ticks until time is up. */
    time: o.time === 'normal' ? Infinity : Number(o.time) * 60 * 60,
    /** How far behind the paddle's face a ball can still be hit. A custom ball can be fast enough to skip the usual stretch in one tick. */
    deep: custom ? 1.12 : 1.02,
  }
}
export type Terms = ReturnType<typeof termsOf>

const player = (charge: number): Player => ({ y: 0, py: 0, vel: 0, stamina: 1, tired: false, charge, dash: 0, hot: 0, lean: 1, armed: 0, held: false, quick: 0, veil: 0, lantern: 0, past: Array(8).fill(0) })

/** `flip` plays the same match with the two sides swapped, so that both players of an online match are player 0 on their own screen. `wait` is the time before the first serve. `custom` is what a custom game changes. `even` deals everybody the same serves and power-ups for a seed, however they play. */
export interface Setup { target?: number; flip?: boolean; wait?: number; custom?: string; even?: boolean }

/** How every online match is set up. */
export const ONLINE = { target: 7, wait: 3 }

export class Match {
  p: [Player, Player]
  balls: Ball[] = []
  motes: Mote[] = []
  well: Well | null = null
  sky: Sky
  /** It hides whatever is behind it. A new one replaces it, it never changes. */
  moon: Star | null = null
  /** Where the centre line is, and which way it drifts first after this serve. */
  net = 0
  private tide: 1 | -1 = 1
  /** Ticks since this serve, and seconds until more meteors. */
  private since = 0
  private rainIn = 0
  events: MatchEvent[] = []
  score: [number, number] = [0, 0]
  /** Seconds until the ball in the middle is served. */
  wait = 0
  rally = 0
  best = 0
  tick = 0
  /** Set once the match is over. In Together it only says that, because nobody wins. */
  winner: 0 | 1 | null = null
  private dice: number
  /** Dice for the power-ups alone. `null`: they share the ones for the serves, so that taking longer over a point changes what comes next. */
  private lots: number | null
  private ids = 0
  private moteIn = 3
  private toward: 1 | -1
  /** Only a guess at what comes next: a ball that gets past somebody flies on until it is known that it did. */
  private guess = false
  target: number
  /** What this match changes about the standard rules, if anything. */
  readonly custom: string
  readonly terms: Terms

  constructor(public seed: number, { target = 7, flip = false, wait, custom, even }: Setup = {}) {
    this.custom = customOf(custom)
    this.terms = termsOf(this.custom)
    this.p = [player(this.terms.refill && 1), player(this.terms.refill && 1)]
    this.target = this.terms.points || target
    this.dice = seed | 0
    this.lots = even ? ~seed : null
    this.toward = this.rnd() < 0.5 !== flip ? 1 : -1
    this.sky = { stars: [], open: this.terms.open, fall: this.terms.fall, snow: this.terms.snow ? { cleared: Array(DRIFTS.cols * DRIFTS.rows).fill(-SETTLE * 0.6), now: 0 } : null }
    this.serve()
    if (wait) this.wait = wait
  }

  /** Seconds left of a time limit. The rally that is still going then is played out, and if that makes it even, the next point wins. */
  get left() { return Math.max(0, this.terms.time - this.tick) * TICK }

  /** Half of a paddle right now, and how far its middle can go. */
  get half() {
    const { half, long, shrink } = this.terms
    return long ? half * (1 + long * Math.max(0, 1 - this.rally / shrink)) : half
  }
  get lim() { return this.terms.long ? W - 0.02 - this.half : this.terms.lim }

  private rnd() {
    return roll((this.dice = advance(this.dice)))
  }

  /** For the power-ups and meteors, whose number depends on how long the rallies are. */
  private lot() {
    return this.lots === null ? this.rnd() : roll((this.lots = advance(this.lots)))
  }

  /** A guess at how the match goes on from here. */
  copy(): Match {
    const m: Match = Object.assign(Object.create(Match.prototype), this)
    m.p = this.p.map((p) => ({ ...p, past: [...p.past] })) as [Player, Player]
    m.balls = this.balls.map((b) => ({ ...b }))
    m.motes = this.motes.map((o) => ({ ...o }))
    m.well = this.well && { ...this.well }
    m.sky = { ...this.sky }
    m.score = [...this.score]
    m.events = []
    m.guess = true
    return m
  }

  /** By turns to each side, from the middle and gently. */
  private serve() {
    const back = this.toward === 1 ? -1 : 1
    this.balls = Array.from({ length: this.terms.balls }, (_, i) => ({ ...this.launch(0, 0, i % 2 ? back : this.toward, (this.rnd() - 0.5) * 0.5, 'set', 0, 0.7), id: ++this.ids }))
    if (this.terms.stars) {
      // As far from one player as from the other, and elsewhere for every serve.
      const x = 0.32 * this.toward
      const y = (0.12 + 0.12 * this.rnd()) * (this.rnd() < 0.5 ? 1 : -1)
      this.sky = { ...this.sky, stars: [{ x, y }, { x: -x, y: -y }] }
    }
    this.tide = this.toward
    this.net = this.since = 0
    if (this.terms.moon) this.rise()
    this.rainIn = 2.5
    this.toward = back
    this.well = null
    this.wait = 1.1
    this.rally = 0
  }

  /** A shot by the rules of this match. */
  launch(x: number, y: number, dir: 1 | -1, off: number, kind: ShotKind, m: number, quick = 1, r = 0): Ball {
    // A big ball touches the paddle and the walls earlier.
    const wall = WALL - r
    const b = r ? shoot(x - Math.sign(x) * r, clamp(y, -wall, wall), dir, off, kind, m, quick * this.terms.pace) : shoot(x, y, dir, off, kind, m, quick * this.terms.pace)
    b.bend *= this.terms.spin
    b.r = r
    return b
  }
  /** How big a ball is once it has been hit again. */
  grown(b: Ball) { return Math.min(BIGGEST, b.r + this.terms.grow) }
  /** Where a ball will arrive and when, by the rules of this match. With `straight`, where it looks as if it will. */
  trace(b: Ball, straight = false, path?: [number, number][]) { return trace(b, straight, path, this.well, this.sky) }

  /** The moon crosses from the top to the bottom and from one end towards the other, in front of the middle. Then it comes back from the other end. */
  private rise() {
    const way = 2 * (W + MOON)
    const gone = this.since * TICK * ORBIT + MOON
    const y = gone % way
    this.moon = { x: this.tide * (Math.floor(gone / way) % 2 ? -1 : 1) * 0.3 * ((2 * y) / way - 1), y: y - W - MOON }
  }
  /** The moon hides this ball from both players. */
  hides({ x, y }: Star) { return !!this.moon && (x - this.moon.x) * (x - this.moon.x) + (y - this.moon.y) * (y - this.moon.y) < MOON * MOON }

  /** One meteor for each player, as like each other as a mirror makes them. */
  private rain() {
    if (this.terms.perseids) {
      // From beside the rival, at a slant that takes them past no wall.
      const off = 0.12 + this.lot() * 0.45
      const side = this.lot() < 0.5 ? 1 : -1
      for (const dir of [this.toward, -this.toward] as (1 | -1)[]) this.balls.push({ ...this.launch(-0.8 * dir, -WALL * side, dir, off * side, 'set', 0, PERSEID.fall, PERSEID.r), id: ++this.ids, loose: true })
      return
    }
    const x = 0.05 + this.lot() * 0.3
    const off = 0.3 + this.lot() * 0.6
    for (const dir of [this.toward, -this.toward] as (1 | -1)[]) this.balls.push({ ...this.launch(x * dir, -WALL, dir, off, 'set', 0, METEOR.fall, METEOR.r), id: ++this.ids, loose: true })
  }

  step(a: Input, b: Input) {
    if (this.winner !== null) return
    this.tick++
    this.move(0, a)
    this.move(1, b)
    if (this.wait > 0) {
      this.wait -= TICK
      if (this.wait <= 0) this.events.push({ type: 'serve' })
      return
    }
    const { motes, every, most, meteors, perseids, drifts, moon } = this.terms
    const { snow } = this.sky
    this.since++
    if (snow) this.sky = { ...this.sky, snow: { ...snow, now: snow.now + 1 } }
    if (moon) this.rise()
    if (drifts) {
      const q = (this.since * TICK * 4) / TIDE % 4
      const at = q < 1 ? q : q < 3 ? 2 - q : q - 4
      this.net = this.tide * DRIFT * at * (1.5 - 0.5 * at * at)
      for (const m of this.motes) m.x = this.net
    }
    if (meteors && (this.rainIn -= TICK) <= 0 && this.balls.length < this.terms.balls + 3) {
      this.rainIn = perseids ? 5 : 7
      this.rain()
    }
    this.moteIn -= TICK
    if (this.moteIn <= 0 && motes.length && this.motes.length < most) {
      this.moteIn = every
      const kind = motes[Math.floor(this.lot() * motes.length)]
      // On the centre line and seen early, so that it is as much one player's as the other's.
      let y = (this.lot() - 0.5) * 0.9
      // Where there are many, keep them apart.
      for (let i = 0; i < 9 && most > 2 && this.motes.some((m) => Math.abs(m.y - y) < 0.1); i++) y = (this.lot() - 0.5) * 0.9
      this.motes.push({ kind, x: this.net, y, age: -1.5 })
    }
    for (const m of this.motes) m.age += TICK
    this.motes = this.motes.filter((m) => m.age < 14)
    if (this.well && --this.well.left <= 0) this.well = null
    for (const ball of [...this.balls]) if (this.ball(ball)) return
  }

  private move(i: 0 | 1, input: Input) {
    const p = this.p[i]
    const { walk, tires, reach, refill } = this.terms
    const { lim } = this
    const to = clamp(input.to / 1000, -lim, lim)
    const d = to - p.y
    p.py = p.y
    if (input.burst && !p.held && p.charge >= 1) p.armed = 0.25
    p.held = input.burst
    if (p.armed > 0) {
      p.armed -= TICK
      // A paddle that follows the hand is never far behind it.
      if (Math.abs(d) > (walk === Infinity ? 0.002 : 0.03)) {
        p.armed = 0
        p.charge = 0
        p.dash = 0.42
        p.lean = d > 0 ? 1 : -1
        this.events.push({ type: 'burst', who: i, y: p.y })
      }
    }
    const dashing = p.dash > 0
    const top = dashing ? Math.max(DASH, walk) : p.tired ? 0 : walk
    const dy = clamp(d, -top * TICK, top * TICK)
    p.y += dy
    p.vel = dy / TICK
    p.hot = Math.max(0, p.hot - TICK)
    if (dashing) {
      p.dash -= TICK
      if (dy) p.lean = dy > 0 ? 1 : -1
      p.hot = HOT
      // It ends where the player wanted to be.
      if (p.dash <= 0 || Math.abs(to - p.y) < 0.002) p.dash = 0
    } else if (tires) {
      const rest = this.wait > 0 ? 3 : Math.abs(dy) > 0.0004 ? 0.25 : 1
      p.stamina = Math.min(1, p.stamina - Math.abs(dy) / reach + TICK * 0.2 * rest)
      if (p.stamina <= 0) {
        p.stamina = 0
        p.tired = true
      } else if (p.stamina > 0.3) p.tired = false
    }
    if (refill) p.charge = Math.min(1, p.charge + TICK / refill)
    p.past.push(p.y)
    p.past.shift()
  }

  /** Which way a paddle has just been moving, if at all. */
  swing(p: Player) {
    if (p.hot > 0) return p.lean
    const moved = p.y - p.past[0]
    return Math.abs(moved) < 0.03 ? 0 : moved > 0 ? 1 : -1
  }

  /** True once nothing is left in play. */
  private ball(b: Ball) {
    const { snow } = this.sky
    const from = snow ? squareOf(b) : 0
    if (fly(b, this.well, this.sky)) this.events.push({ type: 'wall', x: b.x, y: b.y })
    // It leaves a track, one square after the other.
    if (snow && squareOf(b) !== from) this.sky = { ...this.sky, snow: { ...snow, cleared: snow.cleared.map((t, i) => (i === from ? snow.now : t)) } }
    const by = b.dir > 0 ? 0 : 1
    const near = b.r > 0 ? (0.085 + b.r) * (0.085 + b.r) : 0.0072
    for (const m of b.loose ? [] : this.motes) {
      const dx = m.x - b.x
      const dy = m.y - b.y
      if (m.age > 0 && dx * dx + dy * dy < near) this.take(m, b, by)
    }
    if (b.x * b.dir < FACE - b.r) return false
    const i = by ? 0 : 1
    const p = this.p[i]
    const { deep, refill, gain, cap } = this.terms
    const reached = this.half + 0.022 + b.r
    if (b.x * b.dir < deep - b.r && Math.abs(b.y - p.y) <= reached) {
      const m = this.swing(p)
      const kind = shotFor(m, b.dy, p.hot > 0)
      this.rally++
      this.best = Math.max(this.best, this.rally)
      const quick = (1 + Math.min(cap, this.rally * gain)) * (p.quick > 0 ? 1.3 : 1) * (b.r < 0 ? (this.terms.perseids ? PERSEID : METEOR).back : 1)
      if (p.quick > 0) p.quick--
      const dark = p.veil > 0
      if (dark) p.veil--
      if (p.lantern > 0) p.lantern--
      this.balls[this.balls.indexOf(b)] = { ...this.launch(b.dir * FACE, b.y, b.dir > 0 ? -1 : 1, (b.y - p.y) / reached, kind, m, quick, this.grown(b)), id: ++this.ids, dark }
      p.dash = 0
      p.hot = 0
      // The plain shot pays for the others.
      if (kind === 'set') {
        p.stamina = Math.min(1, p.stamina + 0.12)
        if (refill) p.charge = Math.min(1, p.charge + 0.12)
      }
      this.events.push({ type: 'hit', who: i, kind, x: b.dir * FACE, y: b.y, rally: this.rally })
    } else if (b.x * b.dir > 1.06 && !this.guess) {
      if (b.loose) {
        this.balls = this.balls.filter((x) => x !== b)
        return false
      }
      this.score[by]++
      this.events.push({ type: 'point', who: by, x: b.x, y: b.y })
      this.balls = this.balls.filter((x) => x !== b)
      const [a, z] = this.score
      if (this.score[by] >= this.target || (!this.left && a !== z)) {
        this.balls = []
        this.winner = a > z ? 0 : 1
        this.events.push({ type: 'over', who: this.winner })
      } else if (this.balls.some((x) => !x.loose)) return false
      else this.serve()
      this.motes = []
      return true
    }
    return false
  }

  private take(m: Mote, b: Ball, who: 0 | 1) {
    const p = this.p[who]
    const helped = this.terms.together ? this.p : [p]
    m.age = 99
    if (m.kind === 'charge') for (const p of helped) {
      p.charge = this.terms.refill && 1
      p.stamina = 1
      p.tired = false
    } else if (m.kind === 'quicken') {
      b.quick *= 1.3
      p.quick = 3
    } else if (m.kind === 'lantern') for (const p of helped) p.lantern = 3
    else if (m.kind === 'well') this.well = { x: m.x, y: m.y, left: WELL }
    else if (m.kind === 'veil') {
      b.dark = true
      p.veil = 2
    } else if (this.balls.length < this.terms.balls + 2) this.balls.push({ ...b, id: ++this.ids, dy: -b.dy || 0.3, bend: -b.bend })
    this.events.push({ type: 'mote', who, kind: m.kind, x: m.x, y: m.y })
  }
}

/** Every input of a match, enough to watch it again. */
export class Tape {
  inputs: [Input, Input][] = []
  constructor(public seed: number, public setup: Setup = {}) {}
  /** Play one tick of a match and keep what went into it. */
  record(m: Match, a: Input, b: Input) {
    this.inputs.push([{ ...a }, { ...b }])
    m.step(a, b)
  }
  start() { return new Match(this.seed, this.setup) }
}

import { customOf, readOptions } from './custom'
import { ANOMALIES, type Anomaly } from './anomalies'
import { bodiesOf, gapOf, PAIR } from './pair'
import { gathered, grow, type Fruit } from './harvest'
import { bounce, cracked, FLOCK, GROWTH, laid, later, type Nest } from './eggs'
import { KINDS, type MoteKind } from './powerups'
import { rolled, weight } from './snowball'
import { ride, riding, RODE, type Bow, type Ride } from './moonbow'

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
/** Seconds after a boost in which a hit still counts as boosted. */
const HOT = 0.15
const BASE = 0.95
const WALL = W - 0.02
/** Seconds until a boost is back. */
const REFILL = 11
/** How strongly a well pulls, and for how many ticks. */
const PULL = 0.22
const WELL = 600
/** How much smaller a meteor is than a ball, how fast it falls and how fast it goes back. */
const METEOR = { r: -0.005, fall: 0.7, back: 0.75 }
/** The same for the Perseids, which cross the whole court. */
const PERSEID = { r: -0.004, fall: 1.35, back: 0.8 }
/** How big the sun in the middle of the court is, and the moon that slides over it. */
export const SUN = 0.34
export const MOON = 0.4
/** The seconds for which the moon covers all of the sun, slides off, stays away and slides back. */
const [COVERED, SLIDES, AWAY] = [10, 3, 1]
/** How much of a ball behind the moon a Lantern shows. */
const GLIMPSE = 0.4
/** Snow lies in squares of this size. It takes this many ticks to get as deep as it gets. */
export const DRIFTS = { cols: 20, rows: 12, size: 0.1 }
const SETTLE = 60 * 20
/** How big a slow zone is, and how much of a ball's speed it takes. */
export const ZONE = 0.17
const THICK = 0.62
/** How far around its middle a twister throws a ball, how hard, and the steepest that it makes one. */
export const WHIRL = 0.13
const THROW = 4.6
const STEEP = 1.25
/** Where a ball meets a shield, and how fast it comes back. */
const SHIELD = { x: 1.06, back: 0.8 }
/** How far the centre line drifts, and the seconds it takes to go to both sides and back. */
const DRIFT = 0.42
const TIDE = 14

/** Seconds that a firework gives light, and that its light takes to come up. It fades slowly, so that the next one comes before it is dark and the court never flickers, and comes up slowly enough for players who want less motion. */
const LIGHT = 1.9
const RISE = 0.3
/** More fireworks would only hide each other. */
const SHELLS = 6
/** The most lights that count at once. */
const LAMPS = 8
/** With less light than this on it, nobody can make out a paddle. */
export const DIM = 0.1

export type ShotKind = 'set' | 'curl' | 'cut' | 'comet' | 'stall'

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
  /** How much bigger than usual it is, with the snow on it. Meteors are smaller. */
  r: number
  /** A meteor that nobody has hit yet. Missing it costs nothing. */
  loose: boolean
  /** Two balls that circle each other, this far around. Where the ball is, is their middle. */
  turn?: number
  /** How much fruit it carries. Each is worth another point. */
  load: number
  /** An egg has sent it back towards whoever hit it last. */
  back: boolean
  /** It has been on the rainbow since it was hit. */
  ride?: Ride
  /** Where it was a tick ago, for drawing between ticks. */
  px: number; py: number
}
export interface Mote { kind: MoteKind; x: number; y: number; age: number }
export interface Star { x: number; y: number }
/** A firework that a hit set off, at that tick. `big` goes from 0 to 1 with the rally. */
export interface Shell extends Star { rally: number; big: number; r: number; at: number }
/** How brightly something shines, and how fast that fades with distance. `rally`: it is the firework of that hit. */
export interface Lamp extends Star { a: number; near: number; rally?: number }
/** Gravity where the centre line was when somebody took it, for `left` more ticks. */
export interface Well extends Star { left: number }
/** When a ball last went through every square of the court, and what time it is, in ticks of play. */
export interface Snow { cleared: number[]; now: number }
/** Slow zones and a twister, which wander from where they are at a serve. `way` and `side` say to which side, `from` how far along they start, and `now` is in ticks of play. */
export interface Drift { zones: boolean; twister: boolean; way: 1 | -1; side: 1 | -1; from: number; now: number }
/** What the rules of a match do to every flight: stars that bend it, no walls, gravity to one side, snow that sticks to it and makes it slower, eggs that it bounces off, a rainbow that takes it along, and whatever drifts over the court. `swift`: balls can be so fast that a paddle meets them between two ticks. A new one replaces it, it never changes. */
export interface Sky { stars: Star[]; open: boolean; fall: number; snow: Snow | null; nest: Nest | null; drift: Drift | null; swift: boolean; bow?: Bow }
const CLEAR: Sky = { stars: [], open: false, fall: 0, snow: null, nest: null, drift: null, swift: false }
export interface Player {
  y: number; py: number; vel: number
  stamina: number; tired: boolean
  /** How many boosts are in store, and how much of the next one. */
  charge: number
  /** Seconds of boost left, then seconds in which a hit still counts as boosted. */
  dash: number; hot: number; lean: 1 | -1
  /** Seconds a boost still waits for a direction. */
  armed: number
  held: boolean
  /** Stops the next ball that gets past, once. */
  shield: boolean
  /** Hits that Quicken still speeds up, that Veil still hides, and that Lantern still lights the way to. */
  quick: number; veil: number; lantern: number
  /** Starlings that make the paddle longer until the next serve. */
  flock: number
  past: number[]
}
/** `to` is where the paddle should go, in thousandths of the court. */
export interface Input { to: number; boost: boolean }

export type MatchEvent =
  | { type: 'hit'; who: 0 | 1; kind: ShotKind; x: number; y: number; rally: number; shed?: number }
  | { type: 'wall'; x: number; y: number }
  | { type: 'mote'; who: 0 | 1; kind: MoteKind; x: number; y: number }
  | { type: 'shield'; who: 0 | 1; x: number; y: number }
  | { type: 'part'; who: 0 | 1; x: number; y: number }
  | { type: 'gather'; who: 0 | 1; x: number; y: number; load: number }
  | { type: 'point'; who: 0 | 1; x: number; y: number; worth: number }
  | { type: 'egg'; who: 0 | 1; egg: number; open: boolean; x: number; y: number }
  /** Onto the rainbow. `back`: it takes the ball back to who hit it. */
  | { type: 'ride'; who: 0 | 1; x: number; y: number; lane: number; back: boolean }
  | { type: 'boost'; who: 0 | 1; y: number }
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

/** Sine for any angle. */
export const wave = (a: number) => {
  const turn = a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
  return sin(Math.abs(turn) > Math.PI / 2 ? Math.sign(turn) * Math.PI - turn : turn)
}
/** e to the power of −x, for x from 0 up. */
const fade = (x: number) => {
  let v = Math.max(0, 1 - x / 1024)
  for (let i = 0; i < 10; i++) v *= v
  return v
}
/** How much light falls on a place, from 0 to 1. */
export const lightOn = (lamps: Lamp[], x: number, y: number) => Math.min(1, lamps.reduce((sum, l) => sum + l.a * fade(((x - l.x) * (x - l.x) + (y - l.y) * (y - l.y)) * l.near), 0))

/**
 * A ball leaves at an angle set only by `off`, the contact spot from −1 to 1. How it
 * flies from there depends only on the paddle's movement `m`: −1, 0 or 1.
 */
export function shoot(x: number, y: number, dir: 1 | -1, off: number, kind: ShotKind, m: number, quick = 1): Ball {
  const a = clamp(off, -1, 1) * 0.82
  return { id: 0, x, y, px: x, py: y, dx: cos(a) * dir, dy: sin(a), dir, kind, bend: SHOTS[kind].bend * m, quick, dark: false, r: 0, loose: false, load: 0, back: false }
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

/** Where the slow zones are, `ahead` ticks from now. They circle the middle on opposite sides, so each is to one player what the other is to the other. */
export function zonesOf(d: Drift | null, ahead = 0): Star[] {
  if (!d?.zones) return []
  const t = (d.now + ahead) * TICK
  const at = d.side * (d.from * 2 * Math.PI + t * 0.42)
  const out = 0.85 + 0.15 * wave(t * 0.9)
  const [x, y] = [d.way * 0.5 * out * wave(at + Math.PI / 2), 0.33 * out * wave(at)]
  return [{ x, y }, { x: -x, y: -y }]
}
/** Where the twister is, `ahead` ticks from now, and which way it turns: 1 is clockwise. */
export function whirlOf(d: Drift | null, ahead = 0): (Star & { turn: 1 | -1 }) | null {
  if (!d?.twister) return null
  const t = (d.now + ahead) * TICK
  return { x: d.way * 0.42 * wave(t * 0.55), y: d.side * 0.34 * wave(t * 0.37 + Math.PI / 2), turn: d.way * d.side > 0 ? 1 : -1 }
}
const apart = (a: Star, b: Star) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y))

/** How far the moon is from the middle of the court, at a tick of the match. It slides along the centre line, so that it covers as much for one player as for the other, and each time off to the other side. */
export function moonAt(tick: number) {
  const round = COVERED + 2 * SLIDES + AWAY
  const rounds = Math.floor((tick * TICK) / round)
  const t = tick * TICK - rounds * round
  // It never quite stands still. The rest is a hair, so that not even the edge of the sun shows.
  const rest = MOON - SUN - 0.004
  const off = smooth(COVERED, COVERED + SLIDES, t) - smooth(round - SLIDES, round, t)
  const y = t < COVERED ? rest * ((2 * t) / COVERED - 1) : rest + (SUN + MOON - rest) * off
  return rounds % 2 ? -y : y
}

/** Move a ball by one tick. True if it touched a wall. `ahead`: how many ticks from now this is. */
export function fly(b: Ball, well: Well | null = null, sky = CLEAR, ahead = 0, straight = false) {
  b.px = b.x
  b.py = b.y
  let v = BASE * b.quick * SHOTS[b.kind].pace((b.x * b.dir + 1) / 2)
  const deep = sky.snow ? smooth(0.2, 1, depthOf(sky.snow, squareOf(b), ahead)) : 0
  if (sky.snow) v *= weight(b.r)
  // The thickest of them counts.
  if (sky.drift) v *= 1 - THICK * Math.max(0, ...zonesOf(sky.drift, ahead).map((zone) => 1 - smooth(ZONE * 0.75, ZONE, apart(b, zone))))
  if (sky.bow && ride(b, sky.bow, v, ahead, straight)) return false
  const whirl = whirlOf(sky.drift, ahead)
  if (whirl) {
    // It takes the ball along the way it turns, further the longer the ball's path through it is.
    const push = whirl.turn * b.dir
    if (b.dy * push < STEEP) b.dy = push * Math.min(STEEP, b.dy * push + THROW * v * TICK * (1 - smooth(WHIRL * 0.6, WHIRL, apart(b, whirl))))
  }
  b.dy += b.bend * TICK * Math.min(1.4, v)
  if (well) pull(b, well)
  for (const star of sky.stars) pull(b, star)
  if (sky.fall) b.dy += sky.fall * TICK
  if (b.turn !== undefined) b.turn += PAIR.spin * TICK
  b.x += b.dx * v * TICK
  b.y += b.dy * v * TICK
  if (deep) {
    b.r = rolled(b.r, deep, v * TICK)
    // Beside a wall, it grows away from it.
    if (b.dy * b.y <= 0) b.y = clamp(b.y, b.r - WALL, WALL - b.r)
  }
  if (sky.open) {
    // Out on one side, in on the other.
    const out = Math.abs(b.y) > W ? Math.sign(b.y) * 2 * W : 0
    b.y -= out
    b.py -= out
    return false
  }
  const wall = WALL - b.r - (b.turn === undefined ? 0 : PAIR.far)
  if (Math.abs(b.y) <= wall) return false
  b.y = Math.sign(b.y) * (2 * wall - Math.abs(b.y))
  b.dy = -b.dy
  b.bend *= -0.5
  return true
}

/** Where a ball meets a paddle's face, in the tick in which it gets there. */
function meets(b: Ball, sky: Sky) {
  const past = b.x * b.dir - FACE + b.r
  const step = (b.x - b.px) * b.dir
  return sky.swift && past < step ? b.y - ((b.y - b.py) * past) / step : b.y
}

/** Where a ball will arrive and when, in which direction it flies and how much bigger than usual it is then, and how many eggs it opens on the way. Without `well`, or with `straight`, where it only looks as if it will. What the sky does to every ball is never a surprise. */
export function trace(ball: Ball, straight = false, path?: [number, number][], well: Well | null = null, sky = CLEAR) {
  const b = { ...ball }
  if (straight) b.bend = 0
  let nest = sky.nest
  let n = 0
  while (b.x * b.dir < FACE - b.r && n < 1500) {
    path?.push([b.x, b.y])
    n++
    fly(b, !straight && well && n < well.left ? well : null, sky, n, straight)
    const egg = nest && bounce(b, nest, n)
    if (nest && egg) nest = { ...nest, eggs: cracked(nest.eggs, egg) }
  }
  path?.push([b.x, b.y])
  return { y: n ? meets(b, sky) : b.y, dy: b.dy, t: n * TICK, turn: b.turn, dir: b.dir, r: b.r, opens: nest ? sky.nest!.eggs.length - nest.eggs.length : 0 }
}

/** Moving with the ball's drift bends it; moving against it adds backspin; a boost makes either stronger. */
export const shotFor = (m: number, dy: number, boosted: boolean): ShotKind =>
  !m ? 'set' : m * dy >= 0 ? (boosted ? 'comet' : 'curl') : boosted ? 'stall' : 'cut'

/** What a percentage of the standard game comes to. */
const share = (percent: string) => (percent === 'normal' ? 1 : Number(percent) / 100)

/** What a custom game changes, in numbers. Without changes, these are the standard rules. */
function termsOf(custom: string) {
  const o = readOptions(custom)
  const often = { off: 0, half: 0.5, normal: 1, double: 2 }[o.powerups]
  const half = HALF * share(o.size)
  const pace = share(o.ball)
  const speed = share(o.paddle)
  const cap = o.rally === 'fast' ? 1.2 : 0.45
  return {
    /** Half of a paddle, and how far its middle can go. */
    half,
    lim: o.size === 'normal' ? LIM : W - 0.02 - half,
    /** How fast a paddle goes without a boost, and how far from it the hand has to be for one. A fast paddle is never far behind. */
    walk: WALK * speed,
    lag: 0.03 / speed,
    tires: o.stamina !== 'off',
    /** How far a rested paddle can walk before it tires. A faster one gets further in the same time. */
    reach: REACH * speed * { half: 0.5, normal: 1, double: 2, off: 1 }[o.stamina],
    /** How many boosts a player can store. */
    boosts: o.boosts === 'normal' ? 1 : Number(o.boosts),
    /** The kinds of power-ups. Charge comes only if there is something to refill. */
    motes: KINDS.filter((kind) => kind !== 'charge' || o.stamina !== 'off' || o.boosts !== '0').filter((kind) => kind !== 'split' || o.event !== 'double'),
    /** Seconds between two power-ups, and how many can wait on the court. */
    every: 5 / often,
    most: 2 * often,
    pace,
    /** How much faster every hit of a rally makes the ball, and the most that adds up to. */
    gain: { normal: 0.015, fast: 0.06 }[o.rally],
    cap,
    runaway: o.rally === 'fast',
    spin: { normal: 1, wild: 2 }[o.spin],
    /** Only the ball gives light, so nothing marks where it lands. */
    night: o.light === 'ball',
    stars: o.stars === 'twin',
    fall: o.gravity === 'low' ? 0.3 : 0,
    open: o.walls === 'off',
    meteors: o.meteors === 'on' || o.event === 'perseids',
    /** They cross the whole court. */
    perseids: o.event === 'perseids',
    moon: o.event === 'eclipse',
    snow: o.event === 'snow',
    eggs: o.event === 'starlings',
    /** Every hit sets one off, which gives light for a moment. */
    fireworks: o.event === 'midnight',
    /** Two balls circle each other from the serve on. */
    pair: o.event === 'double',
    /** Fruit ripens on the court. */
    harvest: o.event === 'harvest',
    /** A rainbow takes balls from one of its ends to the other. */
    bow: o.event === 'moonbow',
    zones: o.zones === 'slow',
    twister: o.twister === 'on',
    /** Each paddle has a shield behind it at every serve. */
    shields: o.shields === 'on',
    chaos: o.chaos === 'on',
    drifts: o.net === 'drifts',
    points: o.points === 'normal' ? 0 : Number(o.points),
    /** How far behind the paddle's face a ball can still be hit. A custom ball can be fast enough to skip the usual stretch in one tick. */
    deep: custom ? Math.max(1.12, FACE + 0.118 * pace) : 1.02,
    swift: pace * (1 + cap) > 1.96 || o.event === 'moonbow',
  }
}
export type Terms = ReturnType<typeof termsOf>

const player = (charge: number): Player => ({ y: 0, py: 0, vel: 0, stamina: 1, tired: false, charge, dash: 0, hot: 0, lean: 1, armed: 0, held: false, shield: false, quick: 0, veil: 0, lantern: 0, flock: 0, past: Array(8).fill(0) })

/** `flip` plays the same match with the two sides swapped, so that both players of an online match are player 0 on their own screen. `wait` is the time before the first serve. `custom` is what a custom game changes. */
export interface Setup { target?: number; flip?: boolean; wait?: number; custom?: string }

/** How every online match is set up. */
export const ONLINE = { target: 7, wait: 3 }

export class Match {
  p: [Player, Player]
  balls: Ball[] = []
  motes: Mote[] = []
  well: Well | null = null
  sky: Sky
  /** The newest is the last. A new list replaces this one, it never changes. */
  shells: Shell[] = []
  /** What grows on the court. A new list replaces this one, it never changes. */
  crop: Fruit[] = []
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
  winner: 0 | 1 | null = null
  private dice: number
  private ids = 0
  private moteIn = 3
  private toward: 1 | -1
  /** Only a guess at what comes next: a ball that gets past somebody flies on until it is known that it did. */
  private guess = false
  target: number
  /** What this match changes about the standard rules, if anything. */
  custom = ''
  /** In numbers. Chaos changes them for every point. */
  terms: Terms
  /** What Chaos has picked for this point. */
  twist: Anomaly | null = null

  constructor(public seed: number, { target = 7, flip = false, wait, custom }: Setup = {}) {
    this.custom = customOf(custom)
    this.terms = termsOf(this.custom)
    this.p = [player(this.terms.boosts), player(this.terms.boosts)]
    this.target = this.terms.points || target
    this.dice = seed | 0
    this.toward = this.rnd() < 0.5 !== flip ? 1 : -1
    this.sky = { ...CLEAR, snow: this.terms.snow ? { cleared: Array(DRIFTS.cols * DRIFTS.rows).fill(-SETTLE * 0.6), now: 0 } : null }
    this.serve()
    if (wait) this.wait = wait
  }

  /** Go on by other rules, even in the middle of a point, for a match that nobody plays. */
  adjust(custom: string) {
    const before = this.terms
    this.custom = customOf(custom)
    if (readOptions(this.custom).chaos === 'normal') this.twist = null
    this.read()
    const { shields, meteors, drifts } = this.terms
    this.target = this.terms.points || 7
    this.lay()
    // Whatever is in the air flies on as if it had been hit by these rules.
    const speed = ({ pace, cap, gain }: Terms) => pace * (1 + Math.min(cap, this.rally * gain))
    for (const b of this.balls) {
      b.quick *= speed(this.terms) / speed(before)
      b.bend *= this.terms.spin / before.spin
    }
    if (meteors && !before.meteors) this.rainIn = 0
    if (!drifts) {
      this.net = 0
      for (const m of this.motes) m.x = 0
    }
    for (const p of this.p) {
      if (shields !== before.shields) p.shield = shields
      p.charge = this.terms.boosts
      if (!this.terms.tires) { p.stamina = 1; p.tired = false }
    }
  }

  private rnd() {
    return roll((this.dice = advance(this.dice)))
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
    if (this.terms.chaos) this.stir()
    this.tide = this.toward
    this.sky = { ...this.sky, stars: [], nest: this.terms.eggs ? laid(this.tide, () => this.rnd()) : null, drift: null }
    this.net = this.since = 0
    const back = this.toward === 1 ? -1 : 1
    this.balls = [{ ...this.launch(0, 0, this.toward, (this.rnd() - 0.5) * 0.5, 'set', 0, 0.7), id: ++this.ids }]
    if (this.terms.pair) this.balls[0].turn = this.rnd() * Math.PI
    this.lay()
    for (const p of this.p) { p.shield = this.terms.shields; p.flock = 0 }
    this.crop = this.terms.harvest ? grow([], 0, this.tide, () => this.rnd()) : []
    if (this.terms.bow) this.sky = { ...this.sky, bow: { way: this.toward, side: this.rnd() < 0.5 ? 1 : -1, from: this.rnd(), now: 0 } }
    // Nobody has aimed a serve.
    if (this.terms.bow) this.balls[0].ride = RODE
    this.rainIn = 2.5
    this.toward = back
    this.well = null
    // Long enough to read what comes.
    this.wait = this.twist ? 2.4 : 1.1
    this.rally = 0
  }

  /** Put on the court what the rules want there. What is there already stays where it is, and the rest is elsewhere for every serve. */
  private lay() {
    const { open, fall, swift, zones, twister } = this.terms
    let { stars, drift } = this.sky
    if (!this.terms.stars) stars = []
    else if (!stars.length) {
      // As far from one player as from the other.
      const x = 0.32 * this.tide
      const y = (0.12 + 0.12 * this.rnd()) * (this.rnd() < 0.5 ? 1 : -1)
      stars = [{ x, y }, { x: -x, y: -y }]
    }
    if (!zones && !twister) drift = null
    else drift = { ...(drift ?? { way: this.tide, side: this.rnd() < 0.5 ? 1 : -1, from: this.rnd(), now: this.since }), zones, twister }
    this.sky = { ...this.sky, stars, open, fall, swift, drift }
  }

  /** Another anomaly for the next point: none that is on already or would change nothing, and never the same twice in a row. */
  private stir() {
    const own = this.custom
    const others = Object.values<Anomaly>(ANOMALIES).filter((m) => m !== this.twist && customOf(`${own}, ${m.custom}`) !== own)
    this.twist = others.length ? others[Math.floor(this.rnd() * others.length)] : null
    this.read()
  }
  private read() { this.terms = termsOf(this.twist ? customOf(`${this.custom}, ${this.twist.custom}`) : this.custom) }

  /** A shot by the rules of this match. */
  launch(x: number, y: number, dir: 1 | -1, off: number, kind: ShotKind, m: number, quick = 1, r = 0): Ball {
    // A small ball touches the paddle and the walls later.
    const wall = WALL - r
    const b = r ? shoot(x - Math.sign(x) * r, clamp(y, -wall, wall), dir, off, kind, m, quick * this.terms.pace) : shoot(x, y, dir, off, kind, m, quick * this.terms.pace)
    b.bend *= this.terms.spin
    b.r = r
    return b
  }
  /** Where a ball will arrive and when, by the rules of this match. With `straight`, where it looks as if it will. */
  trace(b: Ball, straight = false, path?: [number, number][]) { return trace(b, straight, path, this.well, this.sky) }

  /** Half of a player's paddle, and how far its middle can go. */
  half(who: 0 | 1) { return this.terms.half * (1 + GROWTH * this.p[who].flock) }
  lim(who: 0 | 1) { return this.p[who].flock ? W - 0.02 - this.half(who) : this.terms.lim }

  /** How far across the court the moon is, and where it was a tick ago. It doesn't care about points and serves. */
  get moon() { return this.terms.moon ? { y: moonAt(this.tick), py: moonAt(this.tick - 1) } : null }
  /** Where the moon covers the sun, only a Lantern shows anything. */
  hides({ x, y }: Star) {
    if (!this.terms.moon || x * x + y * y >= SUN * SUN) return false
    const off = y - moonAt(this.tick)
    return x * x + off * off < MOON * MOON
  }
  /** How much of a ball can be seen, from 0 to 1. `who` is the player who looks. A serve waits in front of the moon and dips behind it as it flies off. */
  shown(b: Ball, who: 0 | 1 | null = null) {
    if (!this.hides(b)) return this.unveiled(b, who)
    const dips = this.rally || b.loose ? 0 : 1 - smooth(0.05, 0.17, Math.abs(b.x))
    return Math.max(dips, who !== null && this.p[who].lantern > 0 ? GLIMPSE : 0)
  }
  /** The same without the moon: whoever a veiled ball flies to can't see it past the net. */
  unveiled(b: Ball, who: 0 | 1 | null) {
    const lit = who !== null && this.p[who].lantern > 0
    const blind = !lit && who !== null && (b.dir > 0) === (who === 1)
    return b.dark ? 1 - (blind ? 1 : 0.7) * smooth(0, 0.12, (b.x - this.net) * b.dir) : 1
  }
  /** What gives a player light where it is dark: the balls that they can see, and fireworks. `k`: how far between the last two ticks. */
  lamps(who: 0 | 1 | null = null, k = 1): Lamp[] {
    const balls = this.balls.map((b) => ({ x: b.px + (b.x - b.px) * k, y: b.py + (b.y - b.py) * k, a: this.shown(b, who) * (b.loose ? 0.4 : 1), near: 11 }))
    const shells = this.shells.map(({ x, y, rally, big, at }) => {
      const t = (this.tick + k - 1 - at) * TICK
      return { x, y, rally, a: (0.75 + 0.2 * big) * smooth(0, RISE, t) * (1 - smooth(RISE, LIGHT, t)), near: 4.2 - 2.6 * big }
    })
    return [...balls, ...shells.reverse()].slice(0, LAMPS)
  }
  /** One for a hit, on the side that the ball is leaving. */
  private firework(x: number, y: number) {
    const big = clamp((this.rally - 1) / 11, 0, 1)
    const r = 0.14 + 0.28 * big
    const turn = this.rally * 2.4 + y * 30
    const shell = { x: Math.sign(x) * (0.46 + 0.12 * wave(turn)), y: clamp(y * 0.6 + 0.25 * wave(turn * 1.7), -W + r * 0.7, W - r * 0.7), rally: this.rally, big, r, at: this.tick }
    this.shells = [...this.shells, shell].slice(-SHELLS)
  }

  /** One meteor for each player, as like each other as a mirror makes them. */
  private rain() {
    if (this.terms.perseids) {
      // From beside the rival, at a slant that takes them past no wall.
      const off = 0.12 + this.rnd() * 0.45
      const side = this.rnd() < 0.5 ? 1 : -1
      for (const dir of [this.toward, -this.toward] as (1 | -1)[]) this.balls.push({ ...this.launch(-0.8 * dir, -WALL * side, dir, off * side, 'set', 0, PERSEID.fall, PERSEID.r), id: ++this.ids, loose: true })
      return
    }
    const x = 0.05 + this.rnd() * 0.3
    const off = 0.3 + this.rnd() * 0.6
    for (const dir of [this.toward, -this.toward] as (1 | -1)[]) this.balls.push({ ...this.launch(x * dir, -WALL, dir, off, 'set', 0, METEOR.fall, METEOR.r), id: ++this.ids, loose: true })
  }

  step(a: Input, b: Input) {
    if (this.winner !== null) return
    this.tick++
    if (this.shells.length) this.shells = this.shells.filter((s) => (this.tick - s.at) * TICK < LIGHT)
    this.move(0, a)
    this.move(1, b)
    if (this.wait > 0) {
      this.wait -= TICK
      if (this.wait <= 0) this.events.push({ type: 'serve' })
      return
    }
    const { motes, every, most, meteors, perseids, drifts } = this.terms
    const { snow, nest, drift, bow } = this.sky
    this.since++
    if (nest) this.sky = { ...this.sky, nest: later(nest, this.tide, () => this.rnd()) }
    if (drift) this.sky = { ...this.sky, drift: { ...drift, now: this.since } }
    if (snow) this.sky = { ...this.sky, snow: { ...snow, now: snow.now + 1 } }
    if (bow) this.sky = { ...this.sky, bow: { ...bow, now: this.since } }
    if (drifts) {
      const q = (this.since * TICK * 4) / TIDE % 4
      const at = q < 1 ? q : q < 3 ? 2 - q : q - 4
      this.net = this.tide * DRIFT * at * (1.5 - 0.5 * at * at)
      for (const m of this.motes) m.x = this.net
    }
    if (meteors && (this.rainIn -= TICK) <= 0 && this.balls.length < 4) {
      this.rainIn = perseids ? 5 : 7
      this.rain()
    }
    this.moteIn -= TICK
    if (this.moteIn <= 0 && motes.length && this.motes.length < most) {
      this.moteIn = every
      const kind = motes[Math.floor(this.rnd() * motes.length)]
      // On the centre line and seen early, so that it is as much one player's as the other's.
      let y = (this.rnd() - 0.5) * 0.9
      // Where there are many, keep them apart.
      for (let i = 0; i < 9 && most > 2 && this.motes.some((m) => Math.abs(m.y - y) < 0.1); i++) y = (this.rnd() - 0.5) * 0.9
      this.motes.push({ kind, x: this.net, y, age: -1.5 })
    }
    for (const m of this.motes) m.age += TICK
    this.motes = this.motes.filter((m) => m.age < 14)
    if (this.well && --this.well.left <= 0) this.well = null
    for (const ball of [...this.balls]) if (this.ball(ball)) return
  }

  private move(i: 0 | 1, input: Input) {
    const p = this.p[i]
    const { walk, lag, tires, reach, boosts } = this.terms
    const lim = this.lim(i)
    const to = clamp(input.to / 1000, -lim, lim)
    const d = to - p.y
    p.py = p.y
    if (input.boost && !p.held && p.charge >= 1) p.armed = 0.25
    p.held = input.boost
    if (p.armed > 0) {
      p.armed -= TICK
      if (Math.abs(d) > lag) {
        p.armed = 0
        p.charge--
        p.dash = 0.42
        p.lean = d > 0 ? 1 : -1
        this.events.push({ type: 'boost', who: i, y: p.y })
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
    p.charge = Math.min(boosts, p.charge + TICK / REFILL)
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
    const { ride: rode, dir } = b
    if (fly(b, this.well, this.sky)) this.events.push({ type: 'wall', x: b.x, y: b.y })
    // It leaves a track, one square after the other.
    if (snow && squareOf(b) !== from) this.sky = { ...this.sky, snow: { ...snow, cleared: snow.cleared.map((t, i) => (i === from ? snow.now : t)) } }
    if (b.ride && !rode) {
      const back = b.dir !== dir
      this.events.push({ type: 'ride', who: dir > 0 ? 0 : 1, x: b.x, y: b.y, lane: b.ride.lane, back })
      // To whoever it flies to now, it is another one.
      if (back) this.balls[this.balls.indexOf(b)] = b = { ...b, id: ++this.ids }
    }
    if (this.sky.nest) this.peck(b, this.sky.nest)
    const by = b.dir > 0 ? 0 : 1
    for (const m of b.loose || riding(b) ? [] : this.motes) {
      if (m.age > 0 && bodiesOf(b).some(({ x, y }) => (m.x - x) * (m.x - x) + (m.y - y) * (m.y - y) < (b.r > 0 ? (0.085 + b.r) * (0.085 + b.r) : 0.0072))) this.take(m, b, this.hitter(b))
    }
    if (this.crop.length && !b.loose) this.gather(b, by)
    if (b.x * b.dir < FACE - b.r) return false
    const i = by ? 0 : 1
    const p = this.p[i]
    const { deep, boosts, gain, cap } = this.terms
    const reached = this.half(i) + 0.022 + b.r
    const y = meets(b, this.sky)
    if (b.x * b.dir < deep - b.r && Math.abs(y - p.y) <= reached - Math.abs(gapOf(b.turn))) {
      const m = this.swing(p)
      const kind = shotFor(m, b.dy, p.hot > 0)
      this.rally++
      this.best = Math.max(this.best, this.rally)
      const quick = (1 + Math.min(cap, this.rally * gain)) * (p.quick > 0 ? 1.3 : 1) * (b.r < 0 ? (this.terms.perseids ? PERSEID : METEOR).back : 1)
      if (p.quick > 0) p.quick--
      const dark = p.veil > 0
      if (dark) p.veil--
      if (p.lantern > 0) p.lantern--
      // A boost knocks the snow off.
      const shed = snow && p.hot > 0 ? b.r : 0
      this.balls[this.balls.indexOf(b)] = { ...this.launch(b.dir * FACE, y, b.dir > 0 ? -1 : 1, (y - p.y) / reached, kind, m, quick, b.r - shed), id: ++this.ids, dark, load: b.load }
      if (b.turn !== undefined) this.pass(b, this.balls.find((x) => x.id === this.ids)!, i, p.hot > 0 ? m : 0, (y - p.y) / reached, quick)
      p.dash = 0
      p.hot = 0
      // The plain shot pays for the others.
      if (kind === 'set') {
        p.stamina = Math.min(1, p.stamina + 0.12)
        p.charge = Math.min(boosts, p.charge + 0.12)
      }
      if (this.terms.fireworks) this.firework(b.dir * FACE, y)
      if (this.terms.harvest && this.rally % 2 === 0) this.crop = grow(this.crop, this.rally, this.tide, () => this.rnd())
      this.events.push({ type: 'hit', who: i, kind, x: b.dir * FACE, y, rally: this.rally, ...(shed && { shed }) })
    } else if (b.turn !== undefined) {
      // Whichever the paddle touches comes back alone.
      if (b.x * b.dir > FACE + PAIR.late) this.part(b, i)
    } else if (p.shield && !b.loose && b.x * b.dir > SHIELD.x) {
      p.shield = false
      // It bounces off like off a wall, and doesn't count as a hit.
      this.balls[this.balls.indexOf(b)] = { ...this.launch(b.dir * SHIELD.x, b.y, b.dir > 0 ? -1 : 1, b.dy, 'set', 0, SHIELD.back, b.r), id: ++this.ids, load: b.load }
      this.events.push({ type: 'shield', who: i, x: b.dir * SHIELD.x, y: b.y })
    } else if (b.x * b.dir > 1.06 && !this.guess) {
      if (b.loose) {
        this.balls = this.balls.filter((x) => x !== b)
        return false
      }
      this.score[by] += 1 + b.load
      this.events.push({ type: 'point', who: by, x: b.x, y: b.y, worth: 1 + b.load })
      this.balls = this.balls.filter((x) => x !== b)
      if (this.score[by] >= this.target) {
        this.balls = []
        this.winner = by
        this.events.push({ type: 'over', who: this.winner })
      } else if (this.balls.some((x) => !x.loose)) return false
      else this.serve()
      this.motes = []
      return true
    }
    return false
  }

  /** Two balls that met the paddle go `back` together. A boost to one side, `m`, takes only one along. The other follows more to the other side, and slowly enough to get to both. */
  private pass(b: Ball, back: Ball, who: 0 | 1, m: number, off: number, quick: number) {
    if (!m) {
      back.turn = b.turn
      return
    }
    const { x, y, dir, dark } = back
    const gap = m * Math.abs(gapOf(b.turn))
    back.y = back.py = y + gap
    this.balls.push({ ...this.launch(x, y - gap, dir, clamp(off - m * PAIR.apart, -1, 1), 'set', 0, quick * PAIR.slow), id: ++this.ids, dark })
    this.events.push({ type: 'part', who, x, y })
  }
  /** Two balls that didn’t both meet the paddle go on alone. */
  private part(b: Ball, who: 0 | 1) {
    const each = bodiesOf(b).map((at) => ({ ...b, ...at, px: at.x, py: at.y, turn: undefined, id: ++this.ids }))
    this.balls = this.balls.flatMap((x) => (x === b ? each : [x]))
    this.events.push({ type: 'part', who, x: b.dir * FACE, y: b.y })
  }
  /** Who last hit a ball. */
  hitter(b: Ball) { return b.dir > 0 !== b.back ? 0 : 1 }
  /** Crack the egg that a ball has run into, if any. What hatches goes to whoever hit the ball. */
  private peck(b: Ball, nest: Nest) {
    const who = this.hitter(b)
    const egg = bounce(b, nest)
    if (!egg) return
    const eggs = cracked(nest.eggs, egg)
    const open = eggs.length < nest.eggs.length
    this.sky = { ...this.sky, nest: { ...nest, eggs } }
    if (open) this.p[who].flock = Math.min(FLOCK, this.p[who].flock + 1)
    this.events.push({ type: 'egg', who, egg: egg.id, open, x: egg.x, y: egg.y })
  }

  private take(m: Mote, b: Ball, who: 0 | 1) {
    const p = this.p[who]
    m.age = 99
    if (m.kind === 'charge') {
      p.charge = this.terms.boosts
      p.stamina = 1
      p.tired = false
    } else if (m.kind === 'quicken') {
      b.quick *= 1.3
      p.quick = 3
    } else if (m.kind === 'lantern') p.lantern = 3
    else if (m.kind === 'well') this.well = { x: m.x, y: m.y, left: WELL }
    else if (m.kind === 'veil') {
      b.dark = true
      p.veil = 2
    } else if (this.balls.length < 3) this.balls.push({ ...b, id: ++this.ids, load: 0, dy: -b.dy || 0.3, bend: -b.bend })
    this.events.push({ type: 'mote', who, kind: m.kind, x: m.x, y: m.y })
  }

  /** The ball takes along whatever is ripe where it is. */
  private gather(b: Ball, who: 0 | 1) {
    const fruit = gathered(this.crop, this.rally, b.load, b)
    if (!fruit) return
    this.crop = this.crop.filter((f) => f !== fruit)
    this.events.push({ type: 'gather', who, x: fruit.x, y: fruit.y, load: ++b.load })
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

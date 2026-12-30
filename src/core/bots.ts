import { gapOf, PAIR } from './pair'
import { appetite, yieldOf } from './harvest'
import { BIG } from './snowball'
import { DASH, DIM, FACE, lightOn, randoms, TICK, trace, W, type Ball, type Input, type Match, type ShotKind } from './sim'
import { STARS, type Star } from './stars'

/**
 * The bots, from newcomer to grandmaster. They move a paddle through the same inputs
 * as a person, with the same speed, stamina and boost, and see no more than a person
 * can. Only their eyes and their judgement differ.
 */
export interface Level extends Star {
  label: string
  about: string
  /** Seconds before it reacts to a hit. */
  react: number
  /** How far off its guess is where the ball lands. */
  miss: number
  /** 0 to 1: how much of the spin it sees. */
  read: number
  /** Follows the ball with its eyes until this many seconds before it lands. 0: goes where it will land at once. */
  chase: number
  /** 0 to 1: how well it picks a spot away from the other paddle. */
  aim: number
  /** How often it puts something on the ball, and how often it spends a boost to attack. */
  spin: number
  attack: number
  /** Spends its boost to save a ball that it would not reach. */
  save: number
}

/** How far from the other paddle a shot has to land to be worth as much as one that gets there a second earlier. */
const SOON = 0.15
/** The same for one that comes back. */
const TRAP = 0.6

/** One for each star, from the coolest. */
export const LEVELS: Level[] = [
  { label: 'Newcomer', about: 'Chases the ball and wears itself out.', react: 0.65, miss: 0.185, read: 0, chase: 0.85, aim: 0, spin: 0.1, attack: 0, save: 0 },
  { label: 'Casual', about: 'Gets most straight shots back. Spin fools it.', react: 0.5, miss: 0.14, read: 0, chase: 1.25, aim: 0.15, spin: 0.2, attack: 0, save: 0.3 },
  { label: 'Regular', about: 'Goes where the ball will land, if it flies straight.', react: 0.4, miss: 0.12, read: 0.1, chase: 0, aim: 0.3, spin: 0.35, attack: 0.1, save: 0.6 },
  { label: 'Skilled', about: 'Starts to read spin, and aims away from you.', react: 0.3, miss: 0.092, read: 0.4, chase: 0, aim: 0.5, spin: 0.5, attack: 0.2, save: 0.8 },
  { label: 'Expert', about: 'Bends the ball on purpose and saves its boost.', react: 0.22, miss: 0.06, read: 0.7, chase: 0, aim: 0.7, spin: 0.6, attack: 0.35, save: 1 },
  { label: 'Master', about: 'Finds the open court and seldom guesses wrong.', react: 0.15, miss: 0.034, read: 0.9, chase: 0, aim: 0.85, spin: 0.65, attack: 0.5, save: 1 },
  { label: 'Grandmaster', about: 'Reads every spin and hardly ever misses.', react: 0.09, miss: 0.01, read: 1, chase: 0, aim: 1, spin: 0.7, attack: 0.65, save: 1 },
].map((own, i) => ({ ...STARS[i], ...own }))
/** For sentences: how many there are, and what the first and the last one are called. */
export const MANY = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][LEVELS.length]
export const [FIRST, LAST] = [LEVELS[0], LEVELS.at(-1)!].map(({ label }) => label.toLowerCase())

/** What a shot is worth that an egg sends back, and what an egg is that it opens, as far from the other paddle. */
const RETURN = 0.1
const HATCH = 0.2
/** How big a snowball is, as a share of the biggest, before the better ones spend a boost on it. */
const RIPE = 0.7

interface Plan { ball: Ball; kind: ShotKind; m: number; off: number; err: number; from: number; save: boolean }
interface Landing { y: number; dy: number; t: number; turn?: number; dir?: 1 | -1; r?: number }
/** What it saw of a ball, and when: the ball as it was, where it will land, and what that depends on. */
interface Sight { ball: Ball; sky: Match['sky']; land: Landing; seen: number; by: unknown[]; straight?: number }

export class Bot {
  private rnd: () => number
  private plan: Plan | null = null
  private pressed = 0
  /** The balls that come towards it, as it last saw them. */
  private sights = new Map<Ball, Sight>()
  /** Where it last saw the other paddle. */
  private across = 0

  /** The direction of whatever arrives at this side. */
  private home: 1 | -1

  constructor(private level: Level, private side: 0 | 1, seed: number) {
    this.home = side ? 1 : -1
    this.rnd = randoms(seed ^ 0x5bd1e995)
  }

  think(g: Match): Input {
    const l = this.level
    const me = g.p[this.side]
    const now = g.tick / 60
    this.look(g, now)
    const { walk, open } = g.terms
    const [half, lim] = [g.half(this.side), g.lim(this.side)]
    /** Without walls, the top is next to the bottom. */
    const round = (y: number) => (open && Math.abs(y) > W ? y - Math.sign(y) * 2 * W : y)
    const go = (y: number): Input => ({ to: Math.round(Math.max(-lim, Math.min(lim, y)) * 1000), boost: this.pressed > 0 })
    let ball: Ball | null = null
    let land: Landing = { y: 0, dy: 0, t: 99 }
    const mine = [...this.sights].sort(([a], [b]) => Number(a.loose) - Number(b.loose))
    for (const [b, sight] of mine) {
      // An egg or the rainbow will send it back.
      if (sight.land.dir !== this.home) continue
      const t = { ...sight.land, t: Math.max(0, sight.land.t - (now - sight.seen)) }
      // A meteor costs nothing, so it comes first only if that leaves time to get to the ball that does.
      const after = b.loose && ball && !ball.loose ? l.react * 1.3 + 0.1 + Math.abs(t.y - land.y) / walk : 0
      if (t.t + after < land.t) { land = t; ball = b }
    }
    if (this.pressed > 0) this.pressed--
    if (!ball || g.wait > 0) {
      this.plan = null
      // Drift home while there is nothing to do, with stamina to spare.
      return go(me.stamina > 0.6 ? me.y * 0.5 : me.y)
    }
    if (this.plan?.ball !== ball) this.plan = this.decide(g, ball, land, now)
    const plan = this.plan
    if (now < plan.from) return go(me.y)

    const sight = this.sights.get(ball)!
    /** Where it seemed to go. That is only worked out when it matters, because this takes most of a bot's time. */
    const straight = (sight.straight ??= sight.ball.bend || sight.by[1] || sight.sky.bow ? this.seems(sight) : sight.land.y)
    /** How close the ball had come when it last saw it. */
    const near = 1 - Math.min(1, sight.land.t / 1.6)
    const guess = round(straight + round(land.y - straight) * (me.lantern ? 1 : l.read) + plan.err * (1 - 0.5 * near))
    if (l.chase && land.t > l.chase) return go(sight.ball.y + plan.err)
    // Two balls at once leave less room on the paddle.
    const room = half + ball.r - Math.abs(gapOf(land.turn))
    const spot = Math.max(-lim, Math.min(lim, guess - plan.off * room))
    const boosted = plan.kind === 'comet' || plan.kind === 'stall'

    const gap = Math.abs(spot - me.y) - room * 0.8
    // The shield stops this one.
    if (plan.save && !me.shield && me.charge >= 1 && land.t < 0.5 && gap > (me.tired ? 0 : walk * land.t)) {
      this.pressed = 3
      return go(spot)
    }
    if (boosted && me.charge >= 1 && land.t < 0.14 && Math.abs(me.y - spot) < 0.4) this.pressed = 3
    if (me.dash > 0) return go(boosted ? spot + plan.m * 0.05 : spot)
    // To hit on the move, wait to one side and arrive with the ball.
    const lead = boosted ? DASH * Math.min(land.t, 0.07) : walk * Math.min(land.t, 0.25)
    return go(spot - plan.m * lead + (land.t < 0.06 ? plan.m * 0.05 : 0))
  }

  /** Where a ball would land without its spin. If it would be sent back then, that is no help. */
  private seems({ ball, sky, land }: Sight) {
    const { y, dir } = trace(ball, true, undefined, null, sky)
    return dir === this.home ? y : land.y
  }

  /** Take in whatever a person could see from this side. It doesn't know of a ball that it never saw. */
  private look(g: Match, now: number) {
    const them = g.p[1 - this.side]
    if (!g.terms.night || lightOn(g.lamps(this.side), this.side ? -FACE : FACE, them.y) > DIM) this.across = them.y
    // The better ones see at once that an egg will send their own shot back to them.
    const far = !!g.sky.nest && this.level.read > 0.5
    for (const b of this.sights.keys()) if (!g.balls.includes(b) || (b.dir !== this.home && !far)) this.sights.delete(b)
    for (const b of g.balls) {
      if ((b.dir !== this.home && !far) || g.shown(b, this.side) <= DIM) continue
      const last = this.sights.get(b)
      const by = [g.terms, g.well, g.sky.snow?.cleared, g.sky.nest?.eggs, b.quick, g.wait > 0, !!b.ride]
      // As long as none of these change, it flies on as expected until it gets there, or waits to be served.
      const t = last?.by.every((v, i) => v === by[i]) ? (g.wait > 0 ? last.land.t : Math.round((last.land.t - now + last.seen) / TICK) * TICK) : 0
      const land: Landing = t > 0 ? { ...last!.land, t } : g.trace(b)
      this.sights.set(b, { ball: { ...b }, sky: g.sky, land, seen: now, by })
    }
  }

  /** Once for every ball: which shot to play, and with which part of the paddle. */
  private decide(g: Match, ball: Ball, land: Landing, now: number): Plan {
    const l = this.level
    const r = this.rnd
    const me = g.p[this.side]
    let kind: ShotKind = r() < l.spin ? (r() < 0.55 ? 'curl' : 'cut') : 'set'
    // The better ones keep a boost until there is much snow to knock off.
    const size = g.sky.snow ? Math.max(0, land.r ?? 0) : 0
    const attack = g.sky.snow && size < RIPE * BIG ? l.attack * (1 - l.aim) : l.attack
    if (me.charge >= 1 && r() < attack) kind = r() < 0.55 ? 'comet' : 'stall'
    const along = land.dy >= 0 ? 1 : -1
    const m = kind === 'set' ? 0 : kind === 'cut' || kind === 'stall' ? -along : along
    // The rainbow, where it will be by then.
    const { bow } = g.sky
    const sky = bow ? { ...g.sky, bow: { ...bow, now: bow.now + Math.round(land.t / TICK) } } : g.sky
    let off = (r() - 0.5) * 1.1
    let far = bow ? -99 : -1
    const worth: [off: number, d: number][] = []
    const [mine, theirs] = this.side ? [g.score[1], g.score[0]] : g.score
    const wants = g.terms.harvest ? appetite(mine, theirs, g.target, ball.load) * l.aim : 0
    for (let k = -4; k <= 4; k++) {
      const o = k * 0.19
      const path: [number, number][] | undefined = wants ? [] : undefined
      const { y: to, dir, t, opens } = trace(g.launch(this.side ? FACE : -FACE, land.y, this.side ? -1 : 1, o, kind, m, 1, g.sky.snow ? (kind === 'comet' || kind === 'stall' ? 0 : size) : ball.r), false, path, g.well, sky)
      // One that comes back is no danger to the other player, but one that opens an egg helps.
      const d = ((dir === this.home && !bow ? RETURN : Math.abs(to - this.across)) + HATCH * opens) * l.aim + r() * 0.7 * (1 - l.aim) + (path ? wants * yieldOf(g.crop, g.rally + 1, ball.load, path) : 0)
      if (bow) worth.push([o, d + (dir === this.home ? -TRAP : -SOON * t) * l.aim])
      else if (d > far) { far = d; off = o }
    }
    // The ends are small, so a shot has to be a good one as well if it goes a bit to one side.
    worth.forEach(([o, d], i) => {
      const sum = 2 * d + (worth[i - 1] ?? worth[i])[1] + (worth[i + 1] ?? worth[i])[1]
      if (sum > far) { far = sum; off = o }
    })
    // Two dice make small mistakes common and big ones rare.
    return { ball, kind, m, off, err: (r() + r() - 1) * l.miss * 2, from: now + l.react * (0.7 + 0.6 * r()), save: r() < l.save }
  }
}

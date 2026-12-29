import { DASH, FACE, randoms, TICK, W, type Ball, type Input, type Match, type ShotKind } from './sim'

/**
 * The bots, from newcomer to pro. They move a paddle through the same inputs as a
 * person, with the same speed, stamina and burst. Only their eyes and their
 * judgement differ.
 */
export interface Level {
  name: string
  label: string
  about: string
  color: string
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
  /** How often it puts something on the ball, and how often it spends a burst to attack. */
  spin: number
  attack: number
  /** Spends its burst to save a ball that it would not reach. */
  save: number
}

export const LEVELS: Level[] = [
  { name: 'Proxima', label: 'Newcomer', about: 'Chases the ball and wears itself out.', color: '#ff6a4a', react: 0.65, miss: 0.185, read: 0, chase: 0.85, aim: 0, spin: 0.1, attack: 0, save: 0 },
  { name: 'Arcturus', label: 'Casual', about: 'Gets most straight shots back. Spin fools it.', color: '#ff9a4d', react: 0.5, miss: 0.14, read: 0, chase: 1.25, aim: 0.15, spin: 0.2, attack: 0, save: 0.3 },
  { name: 'Sol', label: 'Regular', about: 'Goes where the ball will land, if it flies straight.', color: '#ffd766', react: 0.4, miss: 0.12, read: 0.1, chase: 0, aim: 0.3, spin: 0.35, attack: 0.1, save: 0.6 },
  { name: 'Procyon', label: 'Skilled', about: 'Starts to read spin, and aims away from you.', color: '#fff0c4', react: 0.3, miss: 0.092, read: 0.4, chase: 0, aim: 0.5, spin: 0.5, attack: 0.2, save: 0.8 },
  { name: 'Vega', label: 'Expert', about: 'Bends the ball on purpose and saves its burst.', color: '#dfe8ff', react: 0.22, miss: 0.06, read: 0.7, chase: 0, aim: 0.7, spin: 0.6, attack: 0.35, save: 1 },
  { name: 'Rigel', label: 'Master', about: 'Finds the open court and seldom guesses wrong.', color: '#a6c4ff', react: 0.15, miss: 0.034, read: 0.9, chase: 0, aim: 0.85, spin: 0.65, attack: 0.5, save: 1 },
  { name: 'Alnitak', label: 'Pro', about: 'Reads everything. Knows when you are tired.', color: '#7ea6ff', react: 0.09, miss: 0.01, read: 1, chase: 0, aim: 1, spin: 0.7, attack: 0.65, save: 1 },
]

/** Who plays Together with somebody who has no partner. */
export const PARTNER = LEVELS.length - 1

/** As fast as a bot moves a paddle that follows the hand. */
const HAND = 1.4

/** `y`, `straight` and `near` are what it last saw of the ball: where it was, where it seemed to go and how close it had come. `land` is where it knew then, at `seen`, that the ball would land. */
interface Plan { ball: Ball; kind: ShotKind; m: number; off: number; err: number; from: number; save: boolean; y: number; straight: number; near: number; land: Landing; seen: number }
interface Landing { y: number; dy: number; t: number }

export class Bot {
  private rnd: () => number
  private plan: Plan | null = null
  private pressed = 0

  constructor(private level: Level, private side: 0 | 1, seed: number) {
    this.rnd = randoms(seed ^ 0x5bd1e995)
  }

  think(g: Match): Input {
    const l = this.level
    const me = g.p[this.side]
    const now = g.tick / 60
    const { half, lim, terms: { walk, open } } = g
    /** Without walls, the top is next to the bottom. */
    const round = (y: number) => (open && Math.abs(y) > W ? y - Math.sign(y) * 2 * W : y)
    const pace = Math.min(walk, HAND)
    const go = (y: number): Input => {
      const to = walk === Infinity ? Math.max(me.y - HAND * TICK, Math.min(me.y + HAND * TICK, y)) : y
      return { to: Math.round(Math.max(-lim, Math.min(lim, to)) * 1000), burst: this.pressed > 0 }
    }
    let ball: Ball | null = null
    let land: Landing = { y: 0, dy: 0, t: 99 }
    /** Behind the moon it goes by what it last saw, and doesn't know of a ball that it never saw. */
    const hidden = (b: Ball) => !me.lantern && g.hides(b)
    const last = this.plan
    const mine = g.balls.filter((b) => (b.dir > 0) === (this.side === 1) && (b === last?.ball || !hidden(b))).sort((a, b) => Number(a.loose) - Number(b.loose))
    for (const b of mine) {
      const t = last && b === last.ball && hidden(b) ? { ...last.land, t: Math.max(0, last.land.t - now + last.seen) } : g.trace(b)
      // A meteor costs nothing, so it comes first only if that leaves time to get to the ball that does.
      const after = b.loose && ball && !ball.loose ? l.react * 1.3 + 0.1 + Math.abs(t.y - land.y) / pace : 0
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
    if (!hidden(ball)) Object.assign(plan, { land, seen: now })
    if (!hidden(ball) && (!ball.dark || ball.x * ball.dir < 0 || me.lantern)) Object.assign(plan, { y: ball.y, straight: g.trace(ball, true).y, near: 1 - Math.min(1, land.t / 1.6) })
    if (now < plan.from) return go(me.y)

    const { straight, near } = plan
    const guess = round(straight + round(land.y - straight) * (me.lantern ? 1 : l.read) + plan.err * (1 - 0.5 * near))
    if (l.chase && land.t > l.chase) return go(plan.y + plan.err)
    const spot = Math.max(-lim, Math.min(lim, guess - plan.off * (half + ball.r)))
    const boosted = plan.kind === 'comet' || plan.kind === 'stall'

    const gap = Math.abs(spot - me.y) - (half + ball.r) * 0.8
    if (plan.save && me.charge >= 1 && land.t < 0.5 && gap > (me.tired ? 0 : pace * land.t)) {
      this.pressed = 3
      return go(spot)
    }
    if (boosted && me.charge >= 1 && land.t < 0.14 && Math.abs(me.y - spot) < 0.4) this.pressed = 3
    if (me.dash > 0) return go(boosted ? spot + plan.m * 0.05 : spot)
    // To hit on the move, wait to one side and arrive with the ball.
    const lead = boosted ? DASH * Math.min(land.t, 0.07) : pace * Math.min(land.t, 0.25)
    return go(spot - plan.m * lead + (land.t < 0.06 ? plan.m * 0.05 : 0))
  }

  /** Once for every ball: which shot to play, and with which part of the paddle. */
  private decide(g: Match, ball: Ball, land: Landing, now: number): Plan {
    const l = this.level
    const r = this.rnd
    const me = g.p[this.side]
    const foe = g.p[1 - this.side]
    const { together } = g.terms
    let kind: ShotKind = r() < l.spin ? (r() < 0.55 ? 'curl' : 'cut') : 'set'
    if (me.charge >= 1 && r() < l.attack) kind = r() < 0.55 ? 'comet' : 'stall'
    // A partner gets the plain shot, as close to them as a rival's would be far away.
    if (together) kind = 'set'
    const along = land.dy >= 0 ? 1 : -1
    const m = kind === 'set' ? 0 : kind === 'cut' || kind === 'stall' ? -along : along
    let off = (r() - 0.5) * 1.1
    let best = -Infinity
    for (let k = -4; k <= 4; k++) {
      const o = k * 0.19
      const to = g.trace(g.launch(this.side ? FACE : -FACE, land.y, this.side ? -1 : 1, o, kind, m, 1, g.grown(ball))).y
      const d = Math.abs(to - foe.y) * (together ? -l.aim : l.aim) + r() * 0.7 * (1 - l.aim)
      if (d > best) { best = d; off = o }
    }
    // Two dice make small mistakes common and big ones rare.
    return { ball, kind, m, off, err: (r() + r() - 1) * l.miss * 2, from: now + l.react * (0.7 + 0.6 * r()), save: r() < l.save, y: ball.y, straight: g.trace(ball, true).y, near: 0, land, seen: now }
  }
}

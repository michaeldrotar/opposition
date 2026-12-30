import { Match, ONLINE, Tape, TICK, type Input, type MatchEvent } from '../core/sim'
import { pack as packInput, unpack as unpackInput } from './witness'

/**
 * One online match, as one of the two players sees it. Both play the same match from
 * the same seed and send each other only their inputs. Nobody waits for the other's:
 * the game goes on with a guess, and when the real inputs arrive it goes back and
 * plays from there again. Neither side is ahead of the other, and both end up with
 * exactly the same match.
 */
export interface DuelPacket {
  /** The tick of the first input, and the inputs from there on. */
  from: number
  inputs: number[]
  /** How many of the other's inputs have arrived. */
  have: number
  /** How many ticks the sender is ahead of what it has heard. */
  lead: number
  /** A tick, and a number that both sides must have got there. */
  check: [number, number]
}

/** Ticks to go on without hearing from the other: two thirds of a second. */
const FAR = 40
const MOST = 180
/** Ticks within which the same thing in a new guess is the same thing. */
const SAME = 20

const whole = (v: unknown): v is number => Number.isInteger(v)
const VERSION = 2
/** What a player wants besides moving. They send `pause` for as long as they pause the match, `resume` until the other's pause has ended, and `stay` once for each minute more. */
export type Ask = 'pause' | 'resume' | 'stay' | null
const ASKS: Ask[] = [null, 'pause', 'resume', 'stay']
const keeps = (ask: Ask) => ask === 'pause' || ask === 'stay'
/** An input is less than this. What the player asks is added on top, as many times this. */
const ASK = 4002
const pack = (i: Input, ask: Ask) => packInput(i) + ASKS.indexOf(ask) * ASK
const unpack = (n: number) => unpackInput(n % ASK)
const asked = (n: number) => ASKS[Math.floor(n / ASK)]

/** Pauses that each player has in a match. */
export const PAUSES = 3
const MINUTE = 60 * 60
/** Ticks that a pause belongs to whoever took it. After that, the other player can end it as well. */
const OWN = 20 * 60
/** Ticks that both players together can add to the first minute of each pause in a match. */
const EXTRA = 5 * MINUTE
/** Ticks from the end of a pause until the match goes on. It has to be more than FAR, so that both players see the countdown. */
const COUNTDOWN = 180
/** Ticks from when two players have found each other until their first match starts, for them to see who it is and to leave what they were doing. */
export const ARRIVAL = 300

/** How far the inputs have been played, and the pause. A match at rest takes inputs without playing them. */
class Course {
  tick = 0
  /** Who has paused the match. */
  holder: 0 | 1 | null = null
  held = 0
  left = [PAUSES, PAUSES]
  /** Ticks left of the match's extra time, and until a pause that has begun to use it ends the match. */
  extra = EXTRA
  until = 0
  /** Nobody came back from a pause in time. The match is over without a winner. */
  lapsed = false
  private last: [Ask, Ask] = [null, null]
  /** `rest`: ticks until the match goes on. It stays at its highest during a pause. */
  constructor(public rest: number) {}
  /** Whose pause the other ended. Until word of it reaches them they still send `pause`, which is not a new one. */
  private cut: 0 | 1 | null = null

  copy() {
    const c = Object.assign(new Course(0), this)
    c.left = [...this.left]
    return c
  }
  /** The pause has lasted so long that the players are asked whether they are still there. */
  get late() { return this.holder !== null && this.held >= MINUTE }

  /** Take one input of each. `first` has the pause if both want it at once. True if the match rests. */
  take(asks: [Ask, Ask], first: 0 | 1) {
    this.tick++
    if (this.lapsed) return true
    const { holder, last } = this
    this.last = asks
    if (holder !== null) {
      this.held++
      if (this.held === MINUTE) this.until = Math.min(MINUTE, this.extra)
      else if (this.late) {
        this.until--
        this.extra--
      }
      for (const who of [0, 1]) if (this.late && asks[who] === 'stay' && last[who] !== 'stay') this.until = Math.min(this.until + MINUTE, this.extra)
      if (!keeps(asks[holder])) this.holder = null
      else if (this.held >= OWN && asks[1 - holder] === 'resume') {
        this.cut = holder
        this.holder = null
      } else if (this.late && this.until <= 0) return (this.lapsed = true)
    }
    if (this.cut !== null && !keeps(asks[this.cut])) this.cut = null
    if (this.holder === null) {
      const next = (first ? [1, 0] as const : [0, 1] as const).find((who) => asks[who] === 'pause' && who !== this.cut && this.left[who])
      if (next === undefined) this.rest = Math.max(0, this.rest - 1)
      else {
        this.holder = next
        this.held = 0
        this.rest = COUNTDOWN
        this.left[next]--
      }
    }
    return this.rest > 0
  }
}

/** Whatever it says about one player, the other says about the other. It starts from the version of the packets, so that two versions do not match. */
const digest = (m: Match, flip: boolean) => {
  const [a, b] = flip ? [1, 0] : [0, 1]
  let n = VERSION + [...m.custom].reduce((sum, c) => sum * 31 % 1e6 + c.charCodeAt(0), 0) * 47 + m.score[a] * 31 + m.score[b] * 37 + m.rally * 41 + m.balls.length * 43
  for (const v of [m.p[a].y, m.p[b].y * 3, m.p[a].stamina * 5, ...m.balls.map((o) => o.y * 7)]) n = (n * 33 + Math.round((v + 9) * 1e6)) % 1e9
  return n
}

export class Duel {
  tape: Tape
  /** The match as far as both players' inputs are known. */
  sure: Match
  /** The match now, with a guess at the other player's latest inputs. */
  live: Match
  /** The two games are no longer the same, which only different versions of the rules can cause. */
  split = false
  private mine: number[] = []
  private theirs: number[] = []
  private sureAt: Course
  private liveAt: Course
  private acked = 0
  /** Ticks that the other side has to wait for this one, evened out. */
  private ahead = 0
  private heard: { key: string; tick: number }[] = []
  private out: MatchEvent[] = []
  private off = { foe: 0, balls: new Map<number, [number, number]>() }
  private checks = new Map<number, number>()
  private last: [number, number] = [0, 0]

  /** `rest`: ticks until it starts. `custom`: what a custom game changes. */
  constructor(seed: number, private flip: boolean, target = ONLINE.target, rest = 0, custom?: string) {
    this.sureAt = new Course(rest)
    this.liveAt = new Course(rest)
    this.tape = new Tape(seed, { ...ONLINE, target, flip, custom })
    this.sure = this.tape.start()
    this.live = this.sure.copy()
  }

  /** The other player has not been heard for so long that the game has to wait. */
  get stuck() { return this.sure.winner === null && this.mine.length - this.theirs.length >= FAR }
  /** How fast to play: whoever is ahead slows down a little until both are at the same tick. */
  get pace() { return 1 - Math.max(0, Math.min(0.2, (this.ahead - 0.7) * 0.04)) }

  /** Ticks until the match goes on, or 0 while it is being played. It stays at its highest during a pause. */
  get rest() { return this.liveAt.rest }
  /** Who has paused the match: this player is 0 and the other 1. */
  get holder() { return this.liveAt.holder }
  /** Pauses that this player has left. */
  get pauses() { return this.liveAt.left[0] }
  /** This player can pause now. */
  get canPause() { return this.holder === null && this.pauses > 0 }
  /** Ticks until whoever did not pause can end the pause. */
  get ownFor() { return Math.max(0, OWN - this.liveAt.held) }
  /** The pause has lasted so long that the players are asked whether they are still there. */
  get late() { return this.liveAt.late }
  /** Ticks until the pause ends the match, once that is certain unless somebody acts. */
  get endsIn() {
    const { late, until, extra, held } = this.liveAt
    return late ? until : extra <= MINUTE ? MINUTE - held + extra : null
  }
  /** There is more time to ask for. */
  get canStay() { return this.liveAt.until < this.liveAt.extra }
  /** Nobody came back from a pause in time. The match is over without a winner. */
  get lapsed() { return this.sureAt.lapsed }

  /** Play one tick with this player's input. */
  step(input: Input, ask: Ask = null) {
    if (this.sure.winner !== null || this.lapsed || this.stuck) return
    this.mine.push(pack(input, ask))
    this.settle()
    this.forward()
    this.fade()
  }

  /** What to tell the other side: every input it has not confirmed yet. */
  packet(): DuelPacket {
    return { from: this.acked, inputs: this.mine.slice(this.acked, this.acked + MOST), have: this.theirs.length, lead: this.mine.length - this.theirs.length, check: this.last }
  }

  receive(p: DuelPacket) {
    const { from, inputs, have, lead, check } = p
    if (!whole(from) || !whole(have) || !whole(lead) || !Array.isArray(inputs) || inputs.length > MOST || !inputs.every((n) => whole(n) && n >= 0 && n < ASKS.length * ASK)) return
    if (have <= this.mine.length) this.acked = Math.max(this.acked, have)
    if (Array.isArray(check)) {
      const own = this.checks.get(check[0])
      if (own !== undefined && own !== check[1]) this.split = true
    }
    const news = from <= this.theirs.length ? inputs.slice(this.theirs.length - from) : []
    if (!news.length) return
    this.theirs.push(...news)
    this.ahead += ((this.mine.length - this.theirs.length - lead) / 2 - this.ahead) * 0.15
    const before = this.live
    this.settle()
    this.rewind()
    this.forward()
    this.soften(before)
  }

  /** What has happened since the last call, each thing once. */
  events() { return this.out.splice(0) }

  /** The match to draw: corrections are spread over a few ticks instead of jumping. */
  shown(): Match {
    const m = this.live
    const v = m.copy()
    v.events = m.events
    const foe = v.p[1]
    const { lim } = v.terms
    foe.y = Math.max(-lim, Math.min(lim, foe.y + this.off.foe))
    foe.py = Math.max(-lim, Math.min(lim, foe.py + this.off.foe))
    for (const b of v.balls) {
      const o = this.off.balls.get(b.id)
      if (!o) continue
      b.x += o[0]; b.px += o[0]
      b.y += o[1]; b.py += o[1]
    }
    return v
  }

  /** Play what is known for certain. */
  private settle() {
    const at = this.sureAt
    while (this.sure.winner === null && at.tick < Math.min(this.mine.length, this.theirs.length)) {
      const i = at.tick
      if (at.take([asked(this.mine[i]), asked(this.theirs[i])], this.flip ? 1 : 0)) continue
      this.tape.record(this.sure, unpack(this.mine[i]), unpack(this.theirs[i]))
      this.tell(this.sure, true)
      if (this.sure.tick % 30 === 0) {
        this.last = [this.sure.tick, digest(this.sure, this.flip)]
        this.checks.set(...this.last)
        this.checks.delete(this.sure.tick - 1200)
      }
    }
  }

  private rewind() {
    this.live = this.sure.copy()
    this.liveAt = this.sureAt.copy()
  }

  /** Guess from there to now: the other player goes on to where they were going, and asks for the same. */
  private forward() {
    if (this.liveAt.tick < this.sureAt.tick || this.sure.winner !== null) this.rewind()
    if (this.sure.winner !== null) return
    const at = this.liveAt
    const guess = this.theirs.length ? this.theirs[this.theirs.length - 1] & ~1 : pack({ to: 0, boost: false }, null)
    while (at.tick < this.mine.length) {
      const i = at.tick
      const foe = i < this.theirs.length ? this.theirs[i] : guess
      if (at.take([asked(this.mine[i]), asked(foe)], this.flip ? 1 : 0)) continue
      this.live.step(unpack(this.mine[i]), unpack(foe))
      this.tell(this.live, false)
    }
  }

  /** The player's own hits are heard at once. What the other does, and every point, is heard when it is certain. */
  private tell(m: Match, sure: boolean) {
    for (const e of m.events.splice(0)) {
      const who = 'who' in e ? e.who : null
      if (!sure && (who === 1 || e.type === 'point' || e.type === 'over')) continue
      const key = `${e.type}${who ?? ''}${e.type === 'hit' ? e.rally : e.type === 'wall' ? Math.sign(e.y) : e.type === 'gather' ? e.load : e.type === 'egg' ? e.egg : ''}`
      this.heard = this.heard.filter((h) => this.sure.tick - h.tick < 90)
      // Two balls can score at almost the same moment, and points are never a guess.
      const known = e.type !== 'point' && this.heard.find((h) => h.key === key && Math.abs(h.tick - m.tick) <= SAME)
      if (known) continue
      this.heard.push({ key, tick: m.tick })
      this.out.push(e)
    }
  }

  private soften(before: Match) {
    if (this.sure.winner !== null) return
    const cap = (v: number) => (Math.abs(v) > 0.4 ? 0 : v)
    this.off.foe = cap(this.off.foe + before.p[1].y - this.live.p[1].y)
    const next = new Map<number, [number, number]>()
    for (const b of this.live.balls) {
      const was = before.balls.find((o) => o.id === b.id && o.dir === b.dir)
      const o = this.off.balls.get(b.id) ?? [0, 0]
      if (was) next.set(b.id, [cap(o[0] + was.x - b.x), cap(o[1] + was.y - b.y)])
    }
    this.off.balls = next
  }
  private fade() {
    const k = 1 - 12 * TICK
    this.off.foe *= k
    for (const o of this.off.balls.values()) {
      o[0] *= k
      o[1] *= k
    }
  }
}

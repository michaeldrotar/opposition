import { LIM, Match, Tape, TICK, type Input, type MatchEvent } from '../core/sim'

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
const pack = (i: Input) => (i.to + 1000) * 2 + Number(i.burst)
const unpack = (n: number): Input => ({ to: (n >> 1) - 1000, burst: !!(n & 1) })

/** Whatever it says about one player, the other says about the other. */
const digest = (m: Match, flip: boolean) => {
  const [a, b] = flip ? [1, 0] : [0, 1]
  let n = m.score[a] * 31 + m.score[b] * 37 + m.rally * 41 + m.balls.length * 43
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
  private acked = 0
  /** Ticks that the other side has to wait for this one, evened out. */
  private ahead = 0
  private heard: { key: string; tick: number }[] = []
  private out: MatchEvent[] = []
  private off = { foe: 0, balls: new Map<number, [number, number]>() }
  private checks = new Map<number, number>()
  private last: [number, number] = [0, 0]

  constructor(seed: number, private flip: boolean, target = 7) {
    this.tape = new Tape(seed, { target, flip, wait: 3 })
    this.sure = this.tape.start()
    this.live = this.sure.copy()
  }

  /** The other player has not been heard for so long that the game has to wait. */
  get stuck() { return this.sure.winner === null && this.mine.length - this.theirs.length >= FAR }
  /** How fast to play: whoever is ahead slows down a little until both are at the same tick. */
  get pace() { return 1 - Math.max(0, Math.min(0.2, (this.ahead - 0.7) * 0.04)) }

  /** Play one tick with this player's input. */
  step(input: Input) {
    if (this.sure.winner !== null || this.stuck) return
    this.mine.push(pack(input))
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
    if (!whole(from) || !whole(have) || !whole(lead) || !Array.isArray(inputs) || inputs.length > MOST || !inputs.every((n) => whole(n) && n >= 0 && n < 4002)) return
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
    this.live = this.sure.copy()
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
    foe.y = Math.max(-LIM, Math.min(LIM, foe.y + this.off.foe))
    foe.py = Math.max(-LIM, Math.min(LIM, foe.py + this.off.foe))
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
    while (this.sure.winner === null && this.sure.tick < Math.min(this.mine.length, this.theirs.length)) {
      const i = this.sure.tick
      this.tape.record(this.sure, unpack(this.mine[i]), unpack(this.theirs[i]))
      this.tell(this.sure, true)
      if (this.sure.tick % 30 === 0) {
        this.last = [this.sure.tick, digest(this.sure, this.flip)]
        this.checks.set(...this.last)
        this.checks.delete(this.sure.tick - 1200)
      }
    }
  }

  /** Guess from there to now: the other player goes on to where they were going. */
  private forward() {
    if (this.live.tick < this.sure.tick || this.sure.winner !== null) this.live = this.sure.copy()
    if (this.sure.winner !== null) return
    const guess = { to: this.theirs.length ? unpack(this.theirs[this.theirs.length - 1]).to : 0, burst: false }
    while (this.live.tick < this.mine.length) {
      const i = this.live.tick
      this.live.step(unpack(this.mine[i]), i < this.theirs.length ? unpack(this.theirs[i]) : guess)
      this.tell(this.live, false)
    }
  }

  /** The player's own hits are heard at once. What the other does, and every point, is heard when it is certain. */
  private tell(m: Match, sure: boolean) {
    for (const e of m.events.splice(0)) {
      const who = 'who' in e ? e.who : null
      if (!sure && (who === 1 || e.type === 'point' || e.type === 'over')) continue
      const key = `${e.type}${who ?? ''}${e.type === 'hit' ? e.rally : e.type === 'wall' ? Math.sign(e.y) : ''}`
      this.heard = this.heard.filter((h) => this.sure.tick - h.tick < 90)
      const known = this.heard.find((h) => h.key === key && Math.abs(h.tick - m.tick) <= SAME)
      if (known) continue
      this.heard.push({ key, tick: m.tick })
      this.out.push(e)
    }
  }

  private soften(before: Match) {
    if (before.tick !== this.live.tick) return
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

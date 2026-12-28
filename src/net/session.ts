import { ARRIVAL, Duel, type DuelPacket } from './duel'
import { Link, type End } from './link'
import type { Way } from './room'

/** `split`: the two have different versions. `idle`: nobody wanted another match for a while. `lapsed`: nobody came back from a pause. */
export type Ending = End | 'split' | 'idle' | 'lapsed'

const whole = (v: unknown): v is number => Number.isInteger(v)

/** How long a finished match stays connected for a rematch. */
const LINGER = 300_000
/** After a pause that nobody came back from, the other side only has to learn of it. */
const FAREWELL = 1500

/** Two people on one connection, playing match after match for as long as both want another. */
export class Session {
  link: Link
  duel: Duel | null = null
  /** Matches won by this player and by the other. */
  wins: [number, number] = [0, 0]
  private round = 0
  private want = 1
  private foeWant = 0
  private seed = 0
  private sendAt = 0
  /** When this match was over. */
  private overAt = Infinity

  constructor(name: string, readonly way: Way, private on: { change: () => void; begin: () => void; end: (why: Ending) => void }) {
    this.link = new Link(name, { change: on.change, end: (why) => on.end(this.duel?.lapsed ? 'lapsed' : why), packet: (p) => this.receive(p) }, way)
  }

  /** This player has asked for another match. */
  get asked() { return this.want > this.round }
  /** The other player has. */
  get invited() { return this.foeWant > this.round }

  beat() {
    this.link.beat()
    const now = performance.now()
    const lapsed = this.duel?.lapsed
    if (lapsed || (this.duel && this.duel.sure.winner !== null)) this.overAt = Math.min(this.overAt, now)
    if (now - this.overAt > (lapsed ? FAREWELL : LINGER)) {
      this.leave()
      return this.on.end(lapsed ? 'lapsed' : 'idle')
    }
    if (!this.link.open || now < this.sendAt) return
    this.sendAt = now + (this.link.path === 'Via server' ? 60 : 30)
    this.link.send({ type: this.link.hosting ? 'snapshot' : 'inputs', round: this.round, want: this.want, seed: this.seed, ...this.duel?.packet() })
  }

  again() {
    this.want = this.round + 1
    this.agree()
    this.on.change()
  }
  leave() { this.link.leave() }

  /** The host starts a match once both want one, and the guest follows. */
  private agree() {
    if (this.link.hosting && this.asked && this.invited) this.begin(crypto.getRandomValues(new Uint32Array(1))[0] | 0)
  }
  private begin(seed: number) {
    this.round++
    this.seed = seed
    this.duel = new Duel(seed, !this.link.hosting, undefined, this.round === 1 ? ARRIVAL : 0)
    this.sendAt = 0
    this.overAt = Infinity
    this.on.begin()
  }

  private receive(p: Record<string, unknown>) {
    if (!whole(p.round) || !whole(p.want)) return
    if (p.want > this.foeWant) {
      this.foeWant = p.want
      this.agree()
      this.on.change()
    }
    if (!this.link.hosting && this.asked && p.round === this.round + 1 && whole(p.seed)) this.begin(p.seed)
    if (p.round !== this.round || !this.duel) return
    this.duel.receive(p as unknown as DuelPacket)
    if (this.duel.split) {
      this.leave()
      this.on.end('split')
    }
  }
}

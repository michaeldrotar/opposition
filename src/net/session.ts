import { ARRIVAL, Duel, type DuelPacket } from './duel'
import { Link, type End } from './link'
import type { GameMode, Leagues, Verdict, Way } from './room'
import { Witness } from './witness'

/** `split`: the two have different versions. `idle`: nobody wanted another match for a while. `lapsed`: nobody came back from a pause. */
export type Ending = End | 'split' | 'idle' | 'lapsed'

/** How long to wait for the other player to be ready, and for their signature on the end. */
const PATIENCE = 15_000
const LAST_WORD = 6000
const whole = (v: unknown): v is number => Number.isInteger(v)

/** How long a finished match stays connected for a rematch. */
const LINGER = 300_000
/** After a pause that nobody came back from, or with two different versions, the other side only has to learn of it. */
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
  /** A ranked match is on its way or being played: what the website says about it. */
  ranked: { counts: boolean; leagues?: Leagues; verdict?: Verdict } | null = null
  private witness: Witness | null = null
  private told = false
  private reported = false
  private since = 0

  constructor(name: string, readonly way: Way, private on: { change: () => void; begin: () => void; end: (why: Ending) => void }, custom?: string, mode?: GameMode) {
    this.link = new Link(name, { change: on.change, end: (why) => on.end(this.duel?.lapsed ? 'lapsed' : this.duel?.split ? 'split' : why), packet: (p) => this.receive(p) }, way, custom, mode)
  }

  /** This player has asked for another match. */
  get asked() { return this.want > this.round }
  /** The other player has. */
  get invited() { return this.foeWant > this.round }

  beat() {
    this.link.beat()
    const now = performance.now()
    const over = this.duel?.lapsed ? 'lapsed' : this.duel?.split ? 'split' : null
    if (over || (this.duel && this.duel.sure.winner !== null)) this.overAt = Math.min(this.overAt, now)
    if (now - this.overAt > (over ? FAREWELL : LINGER)) {
      // Nobody has left a match that ran out of pause, or that two versions can't play.
      this.link.part(!!over)
      return this.on.end(over ?? 'idle')
    }
    if (this.link.open && this.link.room?.ranked) this.rank(now)
    if (!this.link.open || now < this.sendAt) return
    this.sendAt = now + (this.link.path === 'Via server' ? 60 : 30)
    this.link.send({ type: this.link.hosting ? 'snapshot' : 'inputs', round: this.round, want: this.want, seed: this.seed, ...this.duel?.packet(), seal: this.witness?.seal })
  }

  again() {
    this.want = this.round + 1
    this.agree()
    this.on.change()
  }
  leave() { this.link.leave() }

  /** The website starts a ranked match once both players are there, and hears from them how it ended. */
  private rank(now: number) {
    const { seat, room, hosting } = this.link
    const { foeKey, match } = room!.ranked!
    if (!this.told) {
      this.told = true
      this.since = now
      void seat.ready().catch(() => { this.told = false })
    }
    if (!match) return now - this.since > PATIENCE ? this.link.end('failed') : undefined
    if (!this.ranked) {
      this.ranked = { counts: true }
      // Also after either player has left, until there is a result.
      const unfollow = seat.followMatch(match, (news) => {
        if (!news) return
        this.ranked = news
        if (news.verdict) unfollow()
        if (!this.duel) {
          this.begin(news.seed)
          this.witness = new Witness(match, seat.keys!, foeKey, !hosting, this.duel!)
        }
        this.on.change()
      })
    }
    const { witness, duel } = this
    if (!witness || !duel) return
    void witness.beat()
    if (duel.sure.winner === null || this.reported) return void (this.since = now)
    const { finished } = witness
    if (finished) {
      this.reported = this.link.settled = true
      void seat.report(match, finished.film, finished.signature).catch(() => { this.reported = false })
    } else if (now - this.since > LAST_WORD && !this.ranked.verdict) this.link.end('left')
  }

  /** The host starts a match once both want one, and the guest follows. */
  private agree() {
    if (this.link.hosting && !this.link.room?.ranked && this.asked && this.invited) this.begin(crypto.getRandomValues(new Uint32Array(1))[0] | 0)
  }
  private begin(seed: number) {
    this.round++
    this.seed = seed
    this.duel = new Duel(seed, !this.link.hosting, undefined, this.round === 1 ? ARRIVAL : 0, this.link.room?.custom)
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
    if (!this.link.hosting && !this.link.room?.ranked && this.asked && p.round === this.round + 1 && whole(p.seed)) this.begin(p.seed)
    if (p.round !== this.round || !this.duel) return
    this.duel.receive(p as unknown as DuelPacket)
    this.witness?.receive(p.seal)
  }
}

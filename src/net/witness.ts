import type { Input } from '../core/sim'

/**
 * How a ranked match proves itself. While they play, both browsers keep signing
 * everything that both players have done so far. One player's film of the match with
 * the other's signature on it is then enough to play it again elsewhere and to see who
 * won: nobody can invent the other's moves, or change their own afterwards.
 */
export const LONGEST = 60 * 60 * 20
export const EVERY = 60
const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' }
const SIGNING = { name: 'ECDSA', hash: 'SHA-256' }

export const pack = (i: Input) => (i.to + 1000) * 2 + Number(i.burst)
export const unpack = (n: number): Input => ({ to: (n >> 1) - 1000, burst: !!(n & 1) })

/** Both players' inputs, the host's first, in two bytes each. */
export function toFilm(inputs: [Input, Input][], flip: boolean) {
  const film = new DataView(new ArrayBuffer(inputs.length * 4))
  inputs.forEach(([mine, theirs], i) => {
    film.setUint16(i * 4, pack(flip ? theirs : mine))
    film.setUint16(i * 4 + 2, pack(flip ? mine : theirs))
  })
  return film.buffer
}
/** `null` if it is not one. */
export function fromFilm(film: ArrayBuffer): [Input, Input][] | null {
  if (film.byteLength % 4 || film.byteLength > LONGEST * 4) return null
  const view = new DataView(film)
  const all = Array.from({ length: film.byteLength / 4 }, (_, i) => [view.getUint16(i * 4), view.getUint16(i * 4 + 2)])
  return all.every((pair) => pair.every((n) => n < 4002)) ? all.map(([a, b]) => [unpack(a), unpack(b)]) : null
}

/** What gets signed: which match it is and everything in it. */
async function words(match: string, film: ArrayBuffer) {
  const name = new TextEncoder().encode(match)
  const all = new Uint8Array(name.length + 32)
  all.set(name)
  all.set(new Uint8Array(await crypto.subtle.digest('SHA-256', film)), name.length)
  return all
}
export const newKeys = () => crypto.subtle.generateKey(ALGORITHM, false, ['sign', 'verify'])
export const publicKey = (keys: CryptoKeyPair) => crypto.subtle.exportKey('raw', keys.publicKey)
export const sign = async (keys: CryptoKeyPair, match: string, film: ArrayBuffer) => crypto.subtle.sign(SIGNING, keys.privateKey, await words(match, film))
export async function signed(key: ArrayBuffer, match: string, film: ArrayBuffer, signature: ArrayBuffer) {
  try {
    return await crypto.subtle.verify(SIGNING, await crypto.subtle.importKey('raw', key, ALGORITHM, true, ['verify']), signature, await words(match, film))
  } catch {
    return false
  }
}

/** A tick, and a signature on everything up to there. */
export type Seal = [tick: number, signature: string]
/** A match up to some tick, with the other player's signature on it. */
export interface Proof { film: ArrayBuffer; signature: ArrayBuffer }
const toText = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)))
const fromText = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer

/** Signs this player's side of a match and checks the other's. The first signature is due at once, and shows that the match has begun. */
export class Witness {
  /** This player's latest, for the other. */
  seal: Seal | null = null
  /** The other's first that holds: the match has begun for them too. */
  first: Proof | null = null
  /** The other's latest that holds. */
  private proof: { tick: number; signature: ArrayBuffer } | null = null
  private signedTo = -1
  private waiting: Seal[] = []
  private busy = false

  constructor(private match: string, private keys: CryptoKeyPair, private foeKey: ArrayBuffer, private flip: boolean, private duel: { tape: { inputs: [Input, Input][] }; sure: { tick: number; winner: 0 | 1 | null } }) {}

  private film(ticks: number) { return toFilm(this.duel.tape.inputs.slice(0, ticks), this.flip) }

  receive(seal: unknown) {
    if (!Array.isArray(seal) || !Number.isInteger(seal[0]) || typeof seal[1] !== 'string' || seal[1].length > 120) return
    if (seal[0] <= (this.proof?.tick ?? -1) || this.waiting.some(([tick]) => tick === seal[0])) return
    this.waiting = [...this.waiting, seal as Seal].slice(-4)
  }

  /** Call often: signs and checks whatever is due. */
  async beat() {
    if (this.busy) return
    this.busy = true
    try {
      const { tick, winner } = this.duel.sure
      const due = winner !== null ? tick : tick - (tick % EVERY)
      if (due > this.signedTo) {
        this.signedTo = due
        this.seal = [due, toText(await sign(this.keys, this.match, this.film(due)))]
      }
      const next = this.waiting.find(([t]) => t <= this.duel.sure.tick)
      if (next) {
        this.waiting = this.waiting.filter((s) => s !== next)
        const signature = fromText(next[1])
        const film = this.film(next[0])
        if (await signed(this.foeKey, this.match, film, signature)) {
          this.proof = { tick: next[0], signature }
          this.first ??= { film, signature }
        }
      }
    } catch { /* Not a signature. */ } finally {
      this.busy = false
    }
  }

  /** The whole match with the other player's signature, once it is over and they have signed. */
  get finished() {
    const { tick, winner } = this.duel.sure
    return winner !== null && this.proof?.tick === tick ? { film: this.film(tick), signature: this.proof.signature } : null
  }
}

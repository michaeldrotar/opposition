import type { Cosmetic } from '../core/holidays'
import type { Played } from '../core/referee'
import { blank, change, changesFrom, type Changes, type Saved } from '../core/saved'
import { isName, randomName } from '../net/names'
import { shelfOf } from './shelf'

/** What somebody had before they signed in, to be taken along. */
interface Guest { id: string; changes: Changes; won: number[]; lost: number[]; codes: string[] }
/** What a browser keeps for a player with an account. `base`: how things stood when the database last said so, or when they signed in. */
interface Kept { saved: Saved; base: Saved; guests: Guest[] }
/** A finished match that hasn’t been checked yet, and what it brings. */
interface Waiting { match: Played; won?: boolean; reward?: Cosmetic; tries?: number }
/** How to reach the database. It answers `null` if somebody else is signed in by now. */
export interface Server {
  sync(what: { user: string; changes?: Changes; guest?: Guest; match?: Played; wears?: boolean }): Promise<{ saved: Saved; now: number; match?: 'counted' | 'refused' | 'later' } | null>
  vouch(match: Played): Promise<{ code: string } | 'refused' | 'later'>
}

/** The things of guests are under the first name alone. Those of a player with an account have its ID behind it. */
const KEY = 'opposition'
const WHO = 'opposition-player'
const MATCH = 'opposition-match:'
const AHEAD = 'opposition-clock'
const keyOf = (user: string | null) => (user ? `${KEY}:${user}` : KEY)

/** Settings go out this long after the last change, and whatever only matters elsewhere with the next match. */
const PAUSE = 10_000
const QUIET = ['level', 'taught', 'recent']
/** How old news from the database may be when the player comes back to the page. */
const STALE = 10 * 60_000
const AGAIN = 60_000
/** A match that the database can’t check after so many tries is given up. */
const TRIES = 3
/** So many matches fit into what a browser keeps for a page. */
const MOST = 100

const parse = (text: string | null) => { try { return JSON.parse(text ?? 'null') } catch { return null } }
/** What was saved, in the way it is kept now. */
function readSaved(kept: Record<string, unknown> | null): Saved {
  const { custom, ...known } = kept ?? {}
  const clean = blank()
  const saved = Object.fromEntries(Object.keys(clean).map((key) => [key, known[key] ?? clean[key as keyof Saved]])) as unknown as Saved
  return { ...saved, name: isName(saved.name) ? saved.name : randomName(), ...shelfOf({ ...known, custom }) }
}

/** What a browser keeps for the page, or nothing for long if it won't. */
export function storage(): Storage {
  try {
    localStorage.getItem(KEY)
    return localStorage
  } catch {
    const all = new Map<string, string>()
    return {
      get length() { return all.size },
      key: (i) => [...all.keys()][i] ?? null,
      getItem: (key) => all.get(key) ?? null,
      setItem: (key, text) => void all.set(key, text),
      removeItem: (key) => void all.delete(key),
      clear: () => all.clear(),
    }
  }
}

/**
 * Keeps a player's things. Everything is in the browser at once, so that playing never waits.
 * With an account, the database has them too: it hears of every change and every match, and
 * its answer replaces what is here, apart from whatever it hasn't heard yet. Without an
 * account, they stay in the browser until somebody signs in there, and then go along.
 */
export class Keeper {
  /** Always the same object. Call `save` after a change. */
  readonly saved = blank()
  user: string | null = null
  private base: Saved | null = null
  private guests: Guest[] = []
  /** For the rewards of somebody without an account. */
  private codes: string[] = []
  /** The database can be asked, as this player. */
  private open = false
  private busy = false
  private more = false
  private heard = -Infinity
  private timer: ReturnType<typeof setTimeout> | undefined

  /** `on`: something changed that the page didn't change itself. `left`: the things of the last player have gone. */
  constructor(private box: Storage, private server: Server, private on = () => {}, private left = () => {}) {
    this.user = box.getItem(WHO)
    this.load()
  }

  private load() {
    const kept = parse(this.box.getItem(keyOf(this.user)))
    Object.assign(this.saved, readSaved(this.user ? kept?.saved : kept))
    // Whatever they change from here on is news to the database.
    this.base = this.user ? kept?.base ?? structuredClone(this.saved) : null
    this.guests = kept?.guests ?? []
    this.codes = kept?.codes ?? []
  }
  private write() {
    const { saved, base, guests, codes } = this
    this.put(keyOf(this.user), JSON.stringify(this.user ? { saved, base, guests } : { ...saved, codes }))
  }
  private put(key: string, text: string) {
    try {
      this.box.setItem(key, text)
      return true
    } catch { return false /* A private window forgets, or it is full. */ }
  }

  /** The matches that haven’t been checked, the oldest first. */
  private waiting(user = this.user) {
    const head = `${MATCH}${user ?? ''}:`
    const keys = Array.from({ length: this.box.length }, (_, i) => this.box.key(i)!).filter((key) => key.startsWith(head))
    return keys.sort((a, b) => Number(a.slice(head.length)) - Number(b.slice(head.length))).map((key): [string, Waiting] => [key, parse(this.box.getItem(key))]).filter(([, one]) => one)
  }
  private get news() { return this.base ? changesFrom(this.base, this.saved) : {} }

  /** The time by the database’s clock, as far as it is known. This player’s may be wrong. */
  now() { return Date.now() + (Number(this.box.getItem(AHEAD)) || 0) }

  save() {
    this.write()
    if (!Object.keys(this.news).some((key) => !QUIET.includes(key))) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.sync(), PAUSE)
  }

  /** A match against an AI by the standard rules counts, and a holiday’s match can earn its reward. */
  finished(match: Played, { won, reward }: Omit<Waiting, 'match'>) {
    if (won !== undefined && 'level' in match) this.saved[won ? 'won' : 'lost'][match.level]++
    if (reward) this.saved.cosmetics = { ...this.saved.cosmetics, [reward]: true }
    this.write()
    // What a guest wins can’t be told from what somebody made up, so there is no use in checking it.
    if (!reward && (!this.user || this.waiting().length >= MOST)) return
    this.put(`${MATCH}${this.user ?? ''}:${this.now()}`, JSON.stringify({ match, won, reward } satisfies Waiting))
    void this.sync()
  }

  /** Who is signed in, once that is known. Nobody's things are ever mixed with somebody else's. */
  as(user: string | null) {
    if (user === this.user) return
    clearTimeout(this.timer)
    this.open = false
    this.heard = -Infinity
    if (this.user) {
      const { user: last } = this
      // What the database hasn’t heard stays until they are back.
      if (!this.guests.length && !Object.keys(this.news).length && !this.waiting().length) this.box.removeItem(keyOf(last))
      this.enter(user)
      this.left()
    } else this.bring(user!)
    this.on()
  }
  private enter(user: string | null) {
    this.user = user
    if (user) this.put(WHO, user)
    else this.box.removeItem(WHO)
    this.load()
    this.write()
  }
  /** Take a guest's things along to their account. */
  private bring(user: string) {
    const { won, lost } = this.saved
    const own = structuredClone(this.saved)
    const guest: Guest = { id: crypto.randomUUID(), changes: { ...changesFrom({ ...blank(), name: '', level: -1 }, own), cosmetics: own.cosmetics }, won, lost, codes: this.codes }
    const known: Kept | null = parse(this.box.getItem(keyOf(user)))
    const waiting = this.waiting()
    this.put(keyOf(user), JSON.stringify({ saved: known?.saved ?? own, base: known?.base ?? own, guests: [...(known?.guests ?? []), guest] } satisfies Kept))
    for (const [key, one] of waiting) {
      this.box.removeItem(key)
      this.put(key.replace(MATCH, MATCH + user), JSON.stringify(one))
    }
    this.box.removeItem(KEY)
    this.enter(user)
  }

  /** The database can be asked from now on, or no longer. */
  ready(open: boolean) {
    this.open = open
    if (open) void this.sync()
  }
  /** The page has been opened or is back in sight. */
  back() { if (this.user && Date.now() - this.heard > STALE) void this.sync() }
  /** The page goes out of sight, and may not come back. */
  away() { if (Object.keys(this.news).length) void this.sync() }
  /** Another page of the game has changed something here. */
  changed(key: string | null) {
    if (key !== WHO && key !== keyOf(this.user)) return
    const { user } = this
    this.user = this.box.getItem(WHO)
    if (user !== this.user) this.open = false
    this.load()
    if (user && user !== this.user) this.left()
    this.on()
  }

  /** Send what is new, and take in how everything stands. */
  async sync() {
    this.more = true
    if (this.busy) return
    this.busy = true
    clearTimeout(this.timer)
    try {
      while (this.more) {
        this.more = false
        if (await (this.user ? this.tell(this.user) : this.ask())) this.more = true
      }
    } catch { /* It stays here until the next time. */ } finally {
      this.busy = false
    }
  }
  private later() { this.timer = setTimeout(() => void this.sync(), AGAIN) }

  /** True if there is more to send. */
  private async tell(user: string) {
    if (!this.open) return false
    const sent = structuredClone(this.saved)
    const { base, guests: [guest] } = this
    const changes = base ? changesFrom(base, sent) : {}
    const [next] = this.waiting()
    const reward = next?.[1].reward
    const answer = await this.server.sync({
      user,
      ...(Object.keys(changes).length && { changes }),
      ...(guest && { guest }),
      ...(next && { match: next[1].match, ...(reward && { wears: sent.cosmetics[reward] }) }),
    }).catch((e) => { this.failed(next); throw e })
    if (this.user !== user) return true
    if (!answer) return false
    this.heard = Date.now()
    this.put(AHEAD, String(Math.abs(answer.now - this.heard) > 5000 ? answer.now - this.heard : 0))
    if (next && answer.match !== 'later') this.box.removeItem(next[0])
    if (guest) this.guests = this.guests.filter(({ id }) => id !== guest.id)
    // Whatever changed since then comes on top, and what hasn’t been checked still counts here.
    const since = changesFrom(sent, this.saved)
    this.base = answer.saved
    const now = change(answer.saved, since)
    for (const [, { match, won, reward }] of this.waiting()) {
      if (won !== undefined && 'level' in match) {
        const list = won ? 'won' : 'lost'
        now[list] = now[list].map((n, i) => n + Number(i === match.level))
      }
      if (reward) now.cosmetics = { [reward]: this.saved.cosmetics[reward] ?? true, ...now.cosmetics }
    }
    const before = JSON.stringify(this.saved)
    Object.assign(this.saved, now)
    this.write()
    if (before !== JSON.stringify(this.saved)) this.on()
    if (answer.match === 'later') {
      this.later()
      return false
    }
    return !!this.guests.length || !!this.waiting().length
  }

  /** Have a guest's holiday match checked while its holiday is on. */
  private async ask() {
    const [next] = this.waiting()
    if (!next) return false
    const answer = await this.server.vouch(next[1].match).catch((e) => { this.failed(next); throw e })
    if (answer === 'later') {
      this.later()
      return false
    }
    // They may have signed in meanwhile. Then the match is sent again as theirs.
    if (this.user) return true
    this.box.removeItem(next[0])
    if (answer !== 'refused') this.codes = [...this.codes, answer.code]
    this.write()
    return true
  }
  private failed(next?: [string, Waiting]) {
    if (!next) return
    const [key, one] = next
    const tries = (one.tries ?? 0) + 1
    if (tries >= TRIES) this.box.removeItem(key)
    else this.put(key, JSON.stringify({ ...one, tries }))
  }
}

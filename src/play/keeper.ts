import { blank, change, changesFrom, whole, type Changes, type Saved } from '../core/saved'
import { isName, randomName } from '../net/names'
import { waitAfter } from '../net/waits'
import { shelfOf } from './shelf'

/** What goes to the database at once. It counts once, however often it is sent. `guest`: what somebody had before they signed in. */
interface Batch { id: string; changes: Changes; guest?: true }
/** What a browser keeps for a player with an account. `queue` has gone out, or should have, without an answer so far. `base`: how things stood when the database last said so, with the queue on top. */
interface Kept { saved: Saved; base: Saved; queue: Batch[] }
/** Tell the database, and hear how everything stands. `null` if somebody else is signed in by now. */
export type Sync = (what: { user: string; batch?: Batch }) => Promise<Saved | null>

/** The things of guests are under the first name alone. Those of a player with an account have its ID behind it. */
const KEY = 'opposition'
const WHO = 'opposition-player'
const keyOf = (user: string | null) => (user ? `${KEY}:${user}` : KEY)

/** Changes go out together, this long after the last one. */
const PAUSE = 30_000
/** How old news from the database may be when the player comes back to the page. */
const STALE = 10 * 60_000

const parse = (text: string | null) => { try { return JSON.parse(text ?? 'null') } catch { return null } }
const batchOf = (changes: Changes): Batch => ({ id: crypto.randomUUID().slice(0, 8), changes })
/** What two addresses of the game kept for one account: what is `here`, with whatever the database hasn't heard from `there` still to send. */
export function joined(here: string, there: string): string {
  const [ours, theirs]: (Kept | null)[] = [parse(here), parse(there)]
  if (!ours?.base || !theirs?.base) return ours?.base ? here : there
  const news = changesFrom(whole(theirs.base), whole(theirs.saved))
  const queue = [...(ours.queue ?? []), ...(theirs.queue ?? []), ...(Object.keys(news).length ? [batchOf(news)] : [])]
  return JSON.stringify({ ...ours, queue } satisfies Kept)
}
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
 * With an account, the database has them too: it hears of every change, and its answer
 * replaces what is here, apart from whatever it hasn't heard yet. Without an account, they
 * stay in the browser until somebody signs in there, and then go along.
 */
export class Keeper {
  /** Always the same object. Call `save` after a change. */
  readonly saved = blank()
  user: string | null = null
  private base: Saved | null = null
  private queue: Batch[] = []
  /** The database can be asked, as this player. */
  private open = false
  private busy = false
  private more = false
  /** How often in a row it couldn't be asked, and when to try again. */
  private failed = 0
  private next = 0
  private heard = -Infinity
  private timer: ReturnType<typeof setTimeout> | undefined

  /** `on`: something changed that the page didn't change itself. `left`: the things of the last player have gone. */
  constructor(private box: Storage, private ask: Sync, private on = () => {}, private left = () => {}) {
    this.user = box.getItem(WHO)
    this.load()
  }

  private load() {
    const kept = parse(this.box.getItem(keyOf(this.user)))
    Object.assign(this.saved, readSaved(this.user ? kept?.saved : kept))
    // Whatever they change from here on is news to the database.
    this.base = this.user ? (kept?.base ? whole(kept.base) : structuredClone(this.saved)) : null
    this.queue = kept?.queue ?? []
  }
  private write() {
    const { saved, base, queue } = this
    this.put(keyOf(this.user), JSON.stringify(base ? { saved, base, queue } satisfies Kept : saved))
  }
  private put(key: string, text: string) {
    try { this.box.setItem(key, text) } catch { /* A private window forgets, or it is full. */ }
  }
  private get news() { return this.base ? changesFrom(this.base, this.saved) : {} }
  private get fresh() { return Object.keys(this.news).length > 0 }
  /** The database hasn't heard everything, or hasn't said so. */
  private get unsent() { return this.queue.length > 0 || this.fresh }

  save() {
    this.write()
    this.plan()
  }
  /** Send what is new after a pause. What has failed goes again at its own time, however much changes until then. */
  private plan() {
    clearTimeout(this.timer)
    if (!this.open || this.busy || (!this.unsent && !this.failed)) return
    this.timer = setTimeout(() => void this.sync(), this.failed ? Math.max(0, this.next - Date.now()) : PAUSE)
  }

  /** Who is signed in, once that is known. Nobody's things are ever mixed with somebody else's. */
  as(user: string | null) {
    const { user: last } = this
    if (user === last) return
    clearTimeout(this.timer)
    this.open = false
    this.failed = 0
    this.heard = -Infinity
    // What the database hasn’t heard stays until they are back.
    if (!last) this.bring(user!)
    else if (!this.queue.length && !this.fresh) this.box.removeItem(keyOf(last))
    if (user) this.put(WHO, user)
    else this.box.removeItem(WHO)
    this.user = user
    this.load()
    this.write()
    if (last) this.left()
    this.on()
  }
  /** Take a guest's things along to their account. */
  private bring(user: string) {
    const own = structuredClone(this.saved)
    const guest: Batch = { ...batchOf(changesFrom({ ...blank(), name: '' }, own)), guest: true }
    const known: Kept | null = parse(this.box.getItem(keyOf(user)))
    this.put(keyOf(user), JSON.stringify({ saved: own, base: own, ...known, queue: [...(known?.queue ?? []), guest] } satisfies Kept))
    this.box.removeItem(KEY)
  }

  /** The database can be asked from now on, or no longer. */
  ready(open: boolean) {
    this.open = open
    if (open) void this.sync()
  }
  /** The page is back in sight, or online. */
  back() { if (this.failed || (this.user && Date.now() - this.heard > STALE)) void this.sync() }
  /** The page goes out of sight, and may not come back. */
  away() { if (this.unsent) void this.sync() }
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
    try {
      while (this.more) {
        this.more = false
        if (await this.tell()) this.more = true
      }
    } catch {
      this.next = Date.now() + waitAfter(this.failed++)
    } finally {
      this.busy = false
      this.plan()
    }
  }
  /** True if there is more to send. */
  private async tell() {
    const { user } = this
    if (!user || !this.open) return false
    if (!this.queue.length && this.fresh) {
      this.queue = [batchOf(this.news)]
      this.base = structuredClone(this.saved)
      this.save()
    }
    const [batch] = this.queue
    const answer = await this.ask({ user, ...(batch && { batch }) })
    if (this.user !== user) return true
    if (!answer) throw new Error('The database takes this page for somebody else')
    this.heard = Date.now()
    this.failed = 0
    this.queue = this.queue.filter(({ id }) => id !== batch?.id)
    // Whatever has changed here since then comes on top.
    const before = JSON.stringify(this.saved)
    Object.assign(this.saved, change(answer, this.news))
    this.base = answer
    this.save()
    if (before !== JSON.stringify(this.saved)) this.on()
    return this.queue.length > 0
  }
}

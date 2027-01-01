import { madeOf } from '../core/custom'
import { blank, change, changesFrom, progressOf, sane, whole, type Changes, type Saved } from '../core/saved'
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
/** An answer that takes this long may never come. */
const SLOW = 10_000
/** How old news from the database may be when the player comes back to the page. */
const STALE = 10 * 60_000

const parse = (text: string | null) => { try { return JSON.parse(text ?? 'null') } catch { return null } }
const batchOf = (changes: Changes): Batch => ({ id: crypto.randomUUID().slice(0, 8), changes })
/** What two addresses of the game kept for one account: what is `here`, with whatever the database hasn't heard from `there` still to send. */
export function joined(here: string, there: string): string {
  if (!parse(here)?.base || !parse(there)?.base) return parse(here)?.base ? here : there
  const [ours, theirs] = [readKept(here), readKept(there)]
  const news = changesFrom(theirs.base, theirs.saved)
  const queue = [...ours.queue, ...theirs.queue, ...(Object.keys(news).length ? [batchOf(news)] : [])]
  return JSON.stringify({ ...ours, queue } satisfies Kept)
}
/** What a guest had at two addresses of the game, as one save. For what can't be combined, whatever was set `here` counts. Nobody chose the name that was `given` here. */
export function combined(here: string, there: string, given: string | null = null): string {
  if (!isSave(parse(here)) || !isSave(parse(there))) return isSave(parse(there)) ? there : here
  const own = changesFrom({ ...blank(), name: '' }, readSaved(parse(here)))
  if (own.name === given) delete own.name
  return JSON.stringify(change(readSaved(parse(there)), own))
}
/** What somebody had as a guest, to add to their account. */
const guestBatch = (saved: Saved): Batch => ({ ...batchOf(changesFrom({ ...blank(), name: '' }, saved)), guest: true })
/** What is kept for an `account`, with what its player had as a `guest` to go along. */
export function given(account: string, guest: string): string {
  const kept = readKept(account)
  return isSave(parse(guest)) ? JSON.stringify({ ...kept, queue: [...kept.queue, guestBatch(readSaved(parse(guest)))] } satisfies Kept) : account
}
const isSave = (it: unknown) => !!it && typeof it === 'object'
/** What was saved, in the way it is kept now. */
function readSaved(kept: { custom?: unknown } | null, usual?: Saved): Saved {
  const { unread: before, ...saved } = whole(kept, usual)
  const favorites = [...new Set([...saved.favorites, ...(Array.isArray(before) ? before : [])])]
  const unread = favorites.filter((text) => madeOf(text) !== text)
  return { ...saved, ...shelfOf({ ...saved, favorites, custom: kept?.custom }), ...(unread.length && { unread }) }
}
/** The same for a player with an account. What can't be read on one side is as on the other, so that it isn't news to the database. */
function readKept(text: string | null): Kept {
  const { saved: now, base: then, queue } = parse(text) ?? {}
  const { unread = [], ...saved } = readSaved(now ?? null, then && whole(then))
  const { unread: known = [], ...base } = readSaved(then ?? null, structuredClone(saved))
  const news = unread.filter((text) => !known.includes(text))
  return {
    saved: { ...saved, ...(news.length && { unread: news }) },
    base,
    queue: (Array.isArray(queue) ? queue : []).filter((batch) => typeof batch?.id === 'string')
      .map(({ id, changes, guest }) => ({ id, changes: sane(changes), ...(guest === true && { guest }) })),
  }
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
  /** What they had as a guest is still kept as that, because it couldn't be written down as theirs so far. */
  private guest = false
  /** The database can be asked, as this player. */
  private open = false
  private busy = false
  private more = false
  /** How often in a row it couldn't be asked, and when to try again. */
  private failed = 0
  private next = 0
  /** An answer is taking long. */
  private slow = false
  /** The browser wouldn't keep the last change. */
  private lost = false
  private heard = -Infinity
  private timer: ReturnType<typeof setTimeout> | undefined

  /** `on`: something changed that the page didn't change itself. `left`: the things of the last player have gone. `told`: `state` may have changed. */
  constructor(private box: Storage, private ask: Sync, private on = () => {}, private left = () => {}, private told = () => {}) {
    this.user = box.getItem(WHO)
    this.load()
  }

  private load() {
    const text = this.box.getItem(keyOf(this.user))
    this.hold(this.user ? readKept(text) : { saved: readSaved(parse(text)), base: null, queue: [] })
  }
  private hold({ saved, base, queue }: Omit<Kept, 'base'> & { base: Saved | null }) {
    // The last player may have had something that this one hasn't.
    for (const key of Object.keys(this.saved)) Reflect.deleteProperty(this.saved, key)
    Object.assign(this.saved, saved)
    // Whatever they change from here on is news to the database.
    this.base = base
    this.queue = queue
  }
  private write() {
    const { saved, base, queue } = this
    this.lost = !this.put(keyOf(this.user), JSON.stringify(base ? { saved, base, queue } satisfies Kept : saved))
    if (!this.lost) this.moved()
  }
  /** False if the browser won't keep it: a private window may not, or it is full. */
  private put(key: string, text: string) {
    try { this.box.setItem(key, text) } catch { return false }
    return true
  }
  /** What a guest had is safe with their account, so it can go. */
  private moved() {
    if (!this.guest) return
    this.guest = false
    this.box.removeItem(KEY)
    this.put(WHO, this.user!)
  }
  private get news() { return this.base ? changesFrom(this.base, this.saved) : {} }
  private get fresh() { return Object.keys(this.news).length > 0 }
  /** The database hasn't heard everything, or hasn't said so. */
  private get unsent() { return this.queue.length > 0 || this.fresh }
  /** What is new doesn't get to the database, or nobody knows whether it does. */
  get stuck() { return this.failed > 0 || this.slow }
  /** Where everything is saved: in the `account`, there `soon` or not until something works again (`late`), without an account in the `browser`, or `nowhere` if that won't keep it. */
  get state(): 'account' | 'soon' | 'late' | 'browser' | 'nowhere' {
    if (!this.user) return this.lost ? 'nowhere' : 'browser'
    if (!this.unsent) return 'account'
    if (this.open && !this.stuck) return 'soon'
    return this.lost ? 'nowhere' : 'late'
  }

  save() {
    this.write()
    this.plan()
  }
  /** Send what is new after a pause. What has failed goes again at its own time, however much changes until then. */
  private plan() {
    this.told()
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
    this.user = user
    this.guest = !last
    if (last) {
      // What the database hasn’t heard stays until they are back.
      if (!this.unsent) this.box.removeItem(keyOf(last))
      if (user) this.put(WHO, user)
      else this.box.removeItem(WHO)
      this.load()
    } else this.hold(this.brought(user!))
    this.write()
    if (last) this.left()
    this.on()
  }
  /** What this browser keeps for that player, with a guest's things to go along. */
  private brought(user: string): Kept {
    const own = structuredClone(this.saved)
    const text = this.box.getItem(keyOf(user))
    const known: Kept = text ? readKept(text) : { saved: own, base: { ...structuredClone(own), unread: undefined }, queue: [] }
    return { ...known, queue: [...known.queue, guestBatch(own)] }
  }

  /** The database can be asked from now on, or no longer. */
  ready(open: boolean) {
    this.open = open
    this.told()
    if (open) void this.sync()
  }
  /** The page is back in sight, or online. */
  back() { if (this.failed || (this.user && Date.now() - this.heard > STALE)) void this.sync() }
  /** The page goes out of sight, and may not come back. */
  away() { if (this.unsent) void this.sync() }
  /** Another page of the game has changed something here. */
  changed(key: string | null) {
    if (this.guest || (key !== WHO && key !== keyOf(this.user))) return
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
    const slow = setTimeout(() => {
      this.slow = true
      this.told()
    }, SLOW)
    const answer = await this.ask({ user, ...(batch && { batch }) }).finally(() => {
      clearTimeout(slow)
      this.slow = false
    })
    if (this.user !== user) return true
    if (!answer) throw new Error('The database takes this page for somebody else')
    this.heard = Date.now()
    this.failed = 0
    if (batch?.guest) this.moved()
    this.queue = this.queue.filter(({ id }) => id !== batch?.id)
    // Whatever has changed here since then comes on top.
    const before = JSON.stringify(this.saved)
    const stands = progressOf(answer)
    Object.assign(this.saved, change(stands, this.news))
    this.base = stands
    this.save()
    if (before !== JSON.stringify(this.saved)) this.on()
    return this.queue.length > 0
  }
}

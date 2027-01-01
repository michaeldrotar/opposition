import { ConvexClient, ConvexHttpClient } from 'convex/browser'
import type { FunctionReference, FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { RULES } from '../core/sim'
import type { Week } from '../core/weekly'
import type { Sync } from '../play/keeper'
import type { Invitation, Kind, OpenGame, RoomResponse, Way } from './room'
import { newKeys, publicKey, type Proof } from './witness'

const { VITE_CONVEX_URL: url } = import.meta.env as { VITE_CONVEX_URL?: string }
/** Without a database there is nowhere to find each other, and the game is against bots alone. */
export const canMeet = !!url

const { games, ranked, saves, weeks } = api
let live: ConvexClient | undefined
function client() {
  if (live) return live
  live = new ConvexClient(url!, { unsavedChangesWarning: false })
  let timer: ReturnType<typeof setTimeout> | undefined
  live.subscribeToConnectionState(({ isWebSocketConnected, connectionRetries }) => {
    clearTimeout(timer)
    if (isWebSocketConnected && !open) {
      sure = true
      judge(true)
      tell()
    } else if (!isWebSocketConnected) {
      sure = false
      // It often breaks for a moment, such as when a phone wakes up.
      if (connectionRetries && reached) timer = setTimeout(() => { judge(false); void check() }, GRACE)
    }
    open = isWebSocketConnected
  })
  globalThis.addEventListener?.('offline', () => { sure = false; void check() })
  globalThis.addEventListener?.('online', () => void check())
  void check()
  return live
}
/** Whether the database can be reached, as far as is known. Nothing online works without it. */
export let reached = navigator.onLine !== false
/** The database's client has a connection. It may take a minute to notice that there is none any more. */
let open = false
/** It got that after the browser last said that it's offline. */
let sure = false
/** The website didn't answer. */
let away = false
const GRACE = 2000
/** How long the website has to answer, and how long until it's asked again, in ms. */
const PATIENCE = 5000
function judge(now: boolean) {
  if (now === reached) return
  reached = now
  for (const on of [...listeners]) on()
}
let again: ReturnType<typeof setTimeout> | undefined
/** Ask the website itself, because `navigator.onLine` is also true on Wi-Fi without internet. The copy that is played offline never answers this. False if it can't be reached. */
export async function check() {
  clearTimeout(again)
  const now = await fetch('/', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(PATIENCE) }).then(() => true, () => false)
  if (sure) return true
  clearTimeout(again)
  if (!now) {
    away = true
    judge(false)
    again = setTimeout(() => void check(), PATIENCE)
  } else {
    if (open) judge(true)
    tell()
  }
  return now
}
/** After the website was away, whatever waits for a connection tries again at once when the browser says this, such as the database's client. */
function tell() {
  if (!away) return
  away = false
  dispatchEvent(new Event('online'))
}
const listeners = new Set<() => void>()
/** Call `on` whenever that changes. Returns how to stop. */
export function followReach(on: () => void) {
  client()
  listeners.add(on)
  return () => void listeners.delete(on)
}
/** The answer to a request, or a failure as soon as the database can’t be reached. Otherwise the request waits for the connection, and then does what nobody expects any more. */
export function unlessLost<T>(asked: Promise<T>): Promise<T> {
  let stop = () => {}
  const lost = new Promise<never>((_, fail) => {
    const check = () => { if (!reached) fail(new Error('Not connected')) }
    stop = followReach(check)
    check()
  })
  return Promise.race([asked, lost]).finally(stop)
}
/** Its requests still arrive when the page closes right after. */
const leaving = () => new ConvexHttpClient(url!, { fetch: (to, init) => fetch(to, { ...init, keepalive: true }) })
/** Convex cannot stop the same thing twice. */
function once(stop: () => void) {
  let done = false
  return () => {
    if (!done) stop()
    done = true
  }
}
const idOf = (id: string) => id as Id<'games'>
const matchOf = (id: string) => id as Id<'matches'>

/** Play as somebody with an account from now on. `token` is asked for a fresh proof of who they are whenever one is needed. */
export const signAs = (token: () => Promise<string | null>, on: (ok: boolean) => void) => client().setAuth(token, on)

/** What a list says, now and on every change. `null` while the website cannot be reached. Returns how to stop. */
function followList<A extends Record<string, unknown>, T>(list: FunctionReference<'query', 'public', A, T>, args: A, on: (found: T | null) => void) {
  let known: T | undefined
  const stopList = client().onUpdate(list, args, (found) => {
    known = found
    on(found)
  }, () => on(null))
  const check = () => { if (!reached) on(null); else if (known) on(known) }
  const stopReach = followReach(check)
  check()
  return once(() => {
    stopList()
    stopReach()
  })
}
/** Who is waiting for somebody to join. */
export const followGames = (on: (games: OpenGame[] | null) => void) => followList(games.list, {}, on)
/** The weekly challenges so far, the newest first. */
export const followWeeks = (on: (weeks: Week[] | null) => void) => followList(weeks.list, {}, on)
/** Have a challenge picked for this week and for past ones without one. Says when this week began. */
export const beginWeek = () => client().mutation(weeks.begin, {})
/** Change what a week is. Only an admin can. */
export const editWeek = (week: Week) => client().mutation(weeks.edit, week)

/** What the database keeps for players. */
export const syncSaves: Sync = (what) => client().mutation(saves.sync, what)

/** Which game a code leads to. `null` if none does. Fails without a connection. */
export const findGame = (code: string) => unlessLost(client().query(games.invitation, { code }))
/** The same, now and on every change. `undefined` while the website cannot be reached. */
export const followInvitation = (code: string, on: (game: Invitation | null | undefined) => void) =>
  once(client().onUpdate(games.invitation, { code }, on, () => on(undefined)))

/** The code of the last game hosted here. It stays the same if the game has to be put up again. */
let code: string | undefined
/** The next lobby gets another code. */
export const dropCode = () => { code = undefined }
/** The last place to be given up. Until then its game still has the code. */
let left: Promise<unknown> = Promise.resolve()

/** The best players of a season, now and on every change. `null` if they cannot be asked for. */
export const followBoard = (season: number, on: (board: FunctionReturnType<typeof ranked.board> | null) => void) =>
  followList(ranked.board, { season }, on)

/** One player's place in a game, with a token that nobody else knows. */
export class Seat {
  private token = crypto.randomUUID()
  private id = ''
  /** What a ranked match is signed with. */
  keys: CryptoKeyPair | null = null
  /** `kind`: what a game hosted from here is. */
  constructor(private name: string, private kind: Kind = {}) {}

  async take(way: Way): Promise<RoomResponse> {
    const { token, name, kind } = this
    if (typeof way === 'string') await left
    if (way === 'rank') this.keys = await newKeys()
    const room = await (typeof way === 'object' ? client().mutation(games.join, { id: idOf(way.join), token, name })
      : this.keys ? client().mutation(games.seek, { token, name, rules: RULES, key: await publicKey(this.keys) })
      : client().mutation(games.host, { token, name, rules: RULES, code, ...(way === 'private' && { unlisted: true as const }), ...kind }))
    if ('id' in room) this.id = room.id
    if ('code' in room) code = room.code
    return room
  }
  follow(on: (room: RoomResponse) => void) {
    return once(client().onUpdate(games.watch, { id: idOf(this.id), token: this.token }, on, () => {}))
  }
  /** Play anybody from now on, not only somebody at the same level. */
  async widen() {
    return this.moved(await client().mutation(games.widen, { token: this.token }))
  }
  /** Let anybody join the lobby from now on, or only a friend with its code. */
  async admit(anybody: boolean) {
    return this.moved(await client().mutation(games.admit, { token: this.token, anybody }))
  }
  private moved(room: RoomResponse) {
    if ('id' in room) this.id = room.id
    return room
  }
  signal(sdp?: string) { return client().mutation(games.signal, { id: idOf(this.id), token: this.token, sdp }) }
  beat() { return client().mutation(games.beat, { token: this.token }) }
  /** `lost`: not by choice. In a ranked match, leaving by choice is a defeat. `proof`: that it had begun for the other player too. */
  leave(match?: string, lost = false, proof: Proof | null = null) {
    const done = leaving().mutation(games.leave, { token: this.token, ...(match && { match: matchOf(match), lost, proof }) })
    left = done.catch(() => {})
    return done
  }
  ready() { return client().mutation(games.ready, { token: this.token }) }
  followMatch(match: string, on: (news: FunctionReturnType<typeof ranked.follow>) => void) {
    return once(client().onUpdate(ranked.follow, { match: matchOf(match), token: this.token }, on, () => {}))
  }
  report(match: string, film: ArrayBuffer, signature: ArrayBuffer) { return client().mutation(ranked.report, { match: matchOf(match), token: this.token, film, signature }) }
  /** What the relay knows the player by. */
  get pass() { return this.token }
}

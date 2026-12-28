import { ConvexClient, ConvexHttpClient } from 'convex/browser'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import type { Invitation, OpenGame, RoomResponse, Way } from './room'

const { VITE_CONVEX_URL: url } = import.meta.env as { VITE_CONVEX_URL?: string }
/** Without a database there is nowhere to find each other, and the game is against bots alone. */
export const canMeet = !!url

const { games } = api
let live: ConvexClient | undefined
const client = () => (live ??= new ConvexClient(url!, { unsavedChangesWarning: false }))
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

/** Who is waiting for somebody to join, now and on every change. `null` while the website cannot be reached. Returns how to stop. */
export function followGames(on: (games: OpenGame[] | null) => void) {
  let known: OpenGame[] | undefined
  const stopGames = client().onUpdate(games.list, {}, (found) => {
    known = found
    on(found)
  }, () => on(null))
  const stopState = client().subscribeToConnectionState(({ isWebSocketConnected, connectionRetries }) => {
    if (!isWebSocketConnected && connectionRetries) on(null)
    else if (isWebSocketConnected && known) on(known)
  })
  return once(() => {
    stopGames()
    stopState()
  })
}

/** Which game a code leads to. `null` if none does. */
export const findGame = (code: string) => client().query(games.invitation, { code })
/** The same, now and on every change. `undefined` while the website cannot be reached. */
export const followInvitation = (code: string, on: (game: Invitation | null | undefined) => void) =>
  once(client().onUpdate(games.invitation, { code }, on, () => on(undefined)))

/** The code of the last game hosted here. It stays the same if the game has to be put up again. */
let code: string | undefined
/** The next game gets another code. */
export const dropCode = () => { code = undefined }
/** The last place to be given up. Until then its game still has the code. */
let left: Promise<unknown> = Promise.resolve()

/** One player's place in a game, with a token that nobody else knows. */
export class Seat {
  private token = crypto.randomUUID()
  private id = ''
  constructor(private name: string) {}

  async take(way: Way): Promise<RoomResponse> {
    const { token, name } = this
    if (typeof way === 'string') await left
    const room = await (typeof way === 'object' ? client().mutation(games.join, { id: idOf(way.join), token, name }) : client().mutation(games.host, { token, name, code, ...(way === 'private' && { unlisted: true }) }))
    if ('id' in room) this.id = room.id
    if ('code' in room) code = room.code
    return room
  }
  follow(on: (room: RoomResponse) => void) {
    return once(client().onUpdate(games.watch, { id: idOf(this.id), token: this.token }, on, () => {}))
  }
  signal(sdp?: string) { return client().mutation(games.signal, { id: idOf(this.id), token: this.token, sdp }) }
  beat() { return client().mutation(games.beat, { token: this.token }) }
  leave() {
    const done = leaving().mutation(games.leave, { token: this.token })
    left = done.catch(() => {})
    return done
  }
  /** What the relay knows the player by. */
  get pass() { return this.token }
}

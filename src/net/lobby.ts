import { ConvexClient, ConvexHttpClient } from 'convex/browser'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import type { OpenGame, RoomResponse } from './room'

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

/** One player's place in a game, with a token that nobody else knows. */
export class Seat {
  private token = crypto.randomUUID()
  private id = ''
  constructor(private name: string) {}

  /** Join a game, or host one. */
  async take(joining: string | null): Promise<RoomResponse> {
    const { token, name } = this
    const room = await (joining === null ? client().mutation(games.host, { token, name }) : client().mutation(games.join, { id: idOf(joining), token, name }))
    if ('id' in room) this.id = room.id
    return room
  }
  follow(on: (room: RoomResponse) => void) {
    return once(client().onUpdate(games.watch, { id: idOf(this.id), token: this.token }, on, () => {}))
  }
  signal(sdp?: string) { return client().mutation(games.signal, { id: idOf(this.id), token: this.token, sdp }) }
  beat() { return client().mutation(games.beat, { token: this.token }) }
  leave() { return leaving().mutation(games.leave, { token: this.token }) }
  /** What the relay knows the player by. */
  get pass() { return this.token }
}

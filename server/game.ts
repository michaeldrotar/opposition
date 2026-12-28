import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { isName } from '../src/net/names.js'
import { signalLimit } from '../src/net/room.js'
import type {
  OpenGame,
  Room,
  RoomResponse,
  Signal,
} from '../src/net/room.js'

type Player = {
  id: string
  token: string
  name: string
  seen: number
  signal?: Signal
}
export type Game = { id: string; host: Player; guest?: Player }

export const leaseMs = 30_000
const refreshMs = 8000

const player = z.object({ token: z.uuid(), name: z.string().refine(isName) })
const seat = z.object({ token: z.uuid(), id: z.uuid() })
export const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  player.extend({ action: z.literal('host') }),
  player.extend({ action: z.literal('join'), id: z.uuid() }),
  seat.extend({ action: z.literal('poll') }),
  seat.extend({ action: z.literal('leave') }),
  seat.extend({
    action: z.literal('signal'),
    /** Without one, the sender asks to go through the relay. */
    sdp: z.string().startsWith('v=0').max(signalLimit).optional(),
  }),
])
type Request = z.infer<typeof requestSchema>
type SeatRequest = Extract<Request, { id: string }>

const isHere = (member: Player | undefined, now: number) =>
  Boolean(member && now - member.seen < leaseMs)

export function newGame(token: string, name: string, now: number): Game {
  return {
    id: randomUUID(),
    host: { id: randomUUID(), token, name, seen: now },
  }
}

function view(game: Game, self: Player): Room {
  const foe = self === game.host ? game.guest : game.host
  return {
    id: game.id,
    self: self.id,
    hostId: game.host.id,
    foe: foe && { id: foe.id, name: foe.name, signal: foe.signal },
  }
}

export function openGames(games: Game[], now: number): OpenGame[] {
  return games
    .filter(({ host, guest }) => isHere(host, now) && !isHere(guest, now))
    .map(({ id, host }) => ({ id, name: host.name }))
}

/** The relay address of a player: which game they are in, and as whom. */
export function findPlayer(games: Game[], token: string, now: number) {
  for (const { id, host, guest } of games) {
    if (!isHere(host, now)) continue
    const self = [host, guest].find((member) => member?.token === token)
    if (self && isHere(self, now))
      return { room: id, id: self.id, hostId: host.id }
  }
}

/** Answers a request about one game, and says what has to be stored for it. */
export function changeGame(
  before: Game | undefined,
  request: SeatRequest,
  now: number,
): { response: RoomResponse; game?: Game | null } {
  if (!before || !isHere(before.host, now))
    return { response: { status: 'gone' } }
  const game = { ...before }
  let changed = false
  if (game.guest && !isHere(game.guest, now)) {
    // Whoever comes next starts over with the host.
    game.guest = undefined
    game.host = { ...game.host, signal: undefined }
    changed = true
  }

  if (request.action === 'join' && request.token !== game.guest?.token) {
    if (game.guest || request.token === game.host.token)
      return { response: { status: 'full' } }
    const { token, name } = request
    game.guest = { id: randomUUID(), token, name, seen: now }
    changed = true
  }

  const role =
    game.host.token === request.token
      ? 'host'
      : game.guest?.token === request.token
        ? 'guest'
        : undefined
  if (!role) return { response: { status: 'gone' } }
  if (request.action === 'leave') {
    if (role === 'host') return { response: { status: 'left' }, game: null }
    game.guest = undefined
    game.host = { ...game.host, signal: undefined }
    return { response: { status: 'left' }, game }
  }

  const self = { ...(game[role] as Player) }
  game[role] = self
  if (request.action === 'signal') {
    self.signal = request.sdp ? { sdp: request.sdp } : { relay: true }
    changed = true
  }
  if (changed || now - self.seen > refreshMs) {
    self.seen = now
    changed = true
  }
  return { response: view(game, self), game: changed ? game : undefined }
}

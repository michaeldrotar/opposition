/** Open games: brings two players together and passes on what their browsers need to connect. */
import { v } from 'convex/values'
import { isName } from '../src/net/names'
import { CODE_LENGTH, CODE_LETTERS, leaseMs, signalLimit, toCode, type Invitation, type OpenGame, type Room, type RoomResponse } from '../src/net/room'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'

const maxOpen = 100
const isToken = (token: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token)

type Role = 'host' | 'guest'
type Game = Doc<'games'>
const roleOf = (game: Game | null, token: string): Role | null =>
  game?.host.token === token ? 'host' : game?.guest?.token === token ? 'guest' : null

function view(game: Game, role: Role): Room {
  const self = game[role]!
  const foe = role === 'host' ? game.guest : game.host
  return {
    id: game._id,
    self: self.id,
    hostId: game.host.id,
    ...(role === 'host' && game.code && { code: game.code }),
    ...(foe && { foe: { id: foe.id, name: foe.name, ...(foe.signal && { signal: foe.signal }) } }),
  }
}

const openOnes = (ctx: QueryCtx, anyone?: true) =>
  ctx.db.query('games').withIndex('by_open', (q) => q.eq('open', true).eq('anyone', anyone)).take(maxOpen)
const seatOf = (ctx: QueryCtx, token: string) =>
  ctx.db.query('seats').withIndex('by_token', (q) => q.eq('token', token)).unique()

function newMember(token: string, name: string) {
  if (!isToken(token) || !isName(name)) throw new Error('Not a player')
  return { id: crypto.randomUUID(), token, name }
}
const sit = (ctx: MutationCtx, game: Id<'games'>, token: string) =>
  ctx.db.insert('seats', { game, token, seen: Date.now() })
async function open(ctx: MutationCtx, host: Game['host'], more: Pick<Game, 'anyone' | 'code' | 'unlisted'>) {
  const id = await ctx.db.insert('games', { host, open: true, ...more })
  await sit(ctx, id, host.token)
  await ctx.scheduler.runAfter(leaseMs, internal.games.sweep, { id })
  return view((await ctx.db.get(id))!, 'host')
}
async function enter(ctx: MutationCtx, id: Id<'games'>, guest: Game['host']) {
  await ctx.db.patch(id, { guest, open: false })
  await sit(ctx, id, guest.token)
  return view((await ctx.db.get(id))!, 'guest')
}

/** The guest's place is free again, and whoever comes next starts over with the host. */
async function dropGuest(ctx: MutationCtx, { _id, host: { signal, ...host }, guest }: Game) {
  const seat = guest && (await seatOf(ctx, guest.token))
  if (seat) await ctx.db.delete(seat._id)
  await ctx.db.patch(_id, { host, guest: undefined, open: true })
}
async function close(ctx: MutationCtx, id: Id<'games'>) {
  for (const seat of await ctx.db.query('seats').withIndex('by_game', (q) => q.eq('game', id)).collect()) await ctx.db.delete(seat._id)
  await ctx.db.delete(id)
}

export const list = query({
  args: {},
  handler: async (ctx): Promise<OpenGame[]> => (await openOnes(ctx)).filter((g) => !g.unlisted).map(({ _id, host }) => ({ id: _id, name: host.name })),
})

const byCode = (ctx: QueryCtx, code: string) => ctx.db.query('games').withIndex('by_code', (q) => q.eq('code', code)).unique()
/** Which game a code leads to, now and whenever that changes. */
export const invitation = query({
  args: { code: v.string() },
  handler: async (ctx, { code }): Promise<Invitation | null> => {
    const game = await byCode(ctx, code)
    return game && { id: game._id, name: game.host.name, open: game.open }
  },
})

export const host = mutation({
  /** `code`: the one this host had before, to keep links to it working. */
  args: { token: v.string(), name: v.string(), unlisted: v.optional(v.literal(true)), code: v.optional(v.string()) },
  handler: async (ctx, { token, name, unlisted, code }): Promise<RoomResponse> => {
    const member = newMember(token, name)
    if (await seatOf(ctx, token)) return { status: 'gone' }
    if ((await openOnes(ctx)).length >= maxOpen) return { status: 'busy' }
    let free = code && toCode(code)
    while (!free || (await byCode(ctx, free))) free = [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('')
    return open(ctx, member, { code: free, ...(unlisted && { unlisted }) })
  },
})

/** Play whoever has been looking for a match the longest, or wait for the next to look. */
export const seek = mutation({
  args: { token: v.string(), name: v.string() },
  handler: async (ctx, { token, name }): Promise<RoomResponse> => {
    const member = newMember(token, name)
    if (await seatOf(ctx, token)) return { status: 'gone' }
    const [waiting] = await openOnes(ctx, true)
    return waiting ? enter(ctx, waiting._id, member) : open(ctx, member, { anyone: true })
  },
})

export const join = mutation({
  args: { id: v.id('games'), token: v.string(), name: v.string() },
  handler: async (ctx, { id, token, name }): Promise<RoomResponse> => {
    const guest = newMember(token, name)
    const game = await ctx.db.get(id)
    if (!game || game.anyone) return { status: 'gone' }
    if (!game.open || (await seatOf(ctx, token))) return { status: 'full' }
    return enter(ctx, id, guest)
  },
})

/** What one of the two players may know about their game, now and whenever it changes. */
export const watch = query({
  args: { id: v.id('games'), token: v.string() },
  handler: async (ctx, { id, token }): Promise<RoomResponse> => {
    const game = await ctx.db.get(id)
    const role = roleOf(game, token)
    return game && role ? view(game, role) : { status: 'gone' }
  },
})

export const signal = mutation({
  /** Without `sdp`, the sender asks to go through the relay. */
  args: { id: v.id('games'), token: v.string(), sdp: v.optional(v.string()) },
  handler: async (ctx, { id, token, sdp }) => {
    if (sdp !== undefined && (!sdp.startsWith('v=0') || sdp.length > signalLimit)) throw new Error('Not a connection')
    const game = await ctx.db.get(id)
    const role = roleOf(game, token)
    if (!game || !role) return
    await ctx.db.patch(id, { [role]: { ...game[role]!, signal: sdp === undefined ? { relay: true } : { sdp } } })
  },
})

/** A sign of life, which keeps the player's place. */
export const beat = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const seat = await seatOf(ctx, token)
    if (seat) await ctx.db.patch(seat._id, { seen: Date.now() })
  },
})

export const leave = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const seat = await seatOf(ctx, token)
    const game = seat && (await ctx.db.get(seat.game))
    if (!game) return
    if (game.host.token === token) await close(ctx, game._id)
    else await dropGuest(ctx, game)
  },
})

/** Clears out whoever has gone silent, and comes back when the next one could be. */
export const sweep = internalMutation({
  args: { id: v.id('games') },
  handler: async (ctx, { id }) => {
    const game = await ctx.db.get(id)
    if (!game) return
    const seen = async (token?: string) => (token && (await seatOf(ctx, token))?.seen) || 0
    const silent = Date.now() - leaseMs
    const host = await seen(game.host.token)
    if (host <= silent) return close(ctx, id)
    const guest = await seen(game.guest?.token)
    if (game.guest && guest <= silent) await dropGuest(ctx, game)
    await ctx.scheduler.runAt((guest > silent ? Math.min(host, guest) : host) + leaseMs, internal.games.sweep, { id })
  },
})

/** For the relay: which game a player is in, and as whom. */
export const seat = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const found = await seatOf(ctx, token)
    const game = found && (await ctx.db.get(found.game))
    const role = roleOf(game, token)
    return game && role ? { room: game._id as string, id: game[role]!.id, hostId: game.host.id } : null
  },
})

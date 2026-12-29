/** Open games: brings two players together and passes on what their browsers need to connect. */
import { v } from 'convex/values'
import { madeOf } from '../src/core/custom'
import { holidayOf } from '../src/core/holidays'
import { NEAR } from '../src/core/rank'
import { RULES } from '../src/core/sim'
import { isName } from '../src/net/names'
import { CODE_LENGTH, CODE_LETTERS, leaseMs, signalLimit, toCode, type Invitation, type Kind, type OpenGame, type Room, type RoomResponse } from '../src/net/room'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { breakOff, placeOf, start, type Side } from './ranked'
import { gameMode } from './schema'
import { rulesOf } from './weeks'

const maxOpen = 100
const isToken = (token: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token)

type Game = Doc<'games'>
const roleOf = (game: Game | null, token: string): Side | null =>
  game?.host.token === token ? 'host' : game?.guest?.token === token ? 'guest' : null

const isRanked = ({ ranked, rules, guest }: Game) => !!ranked && rules === RULES && !!guest

const kindIn = ({ custom, mode, week }: Kind): Kind => ({ ...(custom && { custom }), ...(mode && { mode }), ...(week !== undefined && { week }) })
function view(game: Game, role: Side): Room {
  const self = game[role]!
  const foe = role === 'host' ? game.guest : game.host
  return {
    id: game._id,
    self: self.id,
    hostId: game.host.id,
    ...(role === 'host' && game.code && { code: game.code }),
    ...kindIn(game),
    ...(foe && { foe: { id: foe.id, name: foe.name, ...(foe.signal && { signal: foe.signal }) } }),
    ...(game.picky && !game.guest && { picky: true as const }),
    ...(isRanked(game) && { ranked: { foeKey: foe!.key!, ...(game.match && { match: game.match }) } }),
  }
}

const openOnes = (ctx: QueryCtx, ranked?: true) =>
  ctx.db.query('games').withIndex('by_open', (q) => q.eq('open', true).eq('ranked', ranked)).take(maxOpen)
const seatOf = (ctx: QueryCtx, token: string) =>
  ctx.db.query('seats').withIndex('by_token', (q) => q.eq('token', token)).unique()

function newMember(token: string, name: string) {
  if (!isToken(token) || !isName(name)) throw new Error('Not a player')
  return { id: crypto.randomUUID(), token, name }
}
const sit = (ctx: MutationCtx, game: Id<'games'>, token: string) =>
  ctx.db.insert('seats', { game, token, seen: Date.now() })
async function open(ctx: MutationCtx, host: Game['host'], more: Kind & Pick<Game, 'code' | 'unlisted' | 'ranked' | 'rules' | 'rating' | 'picky'>) {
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

/** The guest's place is free again, and whoever comes next starts over with the host. A week may have other rules by now. */
async function dropGuest(ctx: MutationCtx, game: Game) {
  const { _id, host: { signal, ready, ...host }, guest } = game
  const seat = guest && (await seatOf(ctx, guest.token))
  if (seat) await ctx.db.delete(seat._id)
  await ctx.db.patch(_id, { host, guest: undefined, open: true, match: undefined, ...(await kindOf(ctx, game)) })
}
export async function close(ctx: MutationCtx, id: Id<'games'>) {
  for (const seat of await ctx.db.query('seats').withIndex('by_game', (q) => q.eq('game', id)).collect()) await ctx.db.delete(seat._id)
  await ctx.db.delete(id)
}

const listing = (game: Game): OpenGame => ({ id: game._id, name: game.host.name, ...kindIn(game) })
export const list = query({
  args: {},
  handler: async (ctx): Promise<OpenGame[]> => (await openOnes(ctx)).filter((g) => !g.unlisted).map(listing),
})

/** Whoever has waited longest for anybody to play the same kind of game with. */
const findSame = (games: Game[], { rules, custom, mode, week }: Kind & Pick<Game, 'rules'>) =>
  games.find((g) => !g.unlisted && g.rules === rules && g.custom === custom && g.mode === mode && g.week === week)

const byCode = (ctx: QueryCtx, code: string) => ctx.db.query('games').withIndex('by_code', (q) => q.eq('code', code)).unique()
/** Which game a code leads to, now and whenever that changes. */
export const invitation = query({
  args: { code: v.string() },
  handler: async (ctx, { code }): Promise<Invitation | null> => {
    const game = await byCode(ctx, code)
    return game && { ...listing(game), open: game.open }
  },
})

/** What a game may say about itself. `null` for a weekly challenge that can’t be played now, or for a holiday’s match by other rules. A week has its rules from the database, whatever a page believes. The pages know when a holiday is on, from the schedule of all Stay Put Games. */
async function kindOf(ctx: QueryCtx, { custom, mode, week }: Kind) {
  if (!mode) return { custom: madeOf(custom) || undefined }
  if (mode === 'holiday') return holidayOf(custom) ? { custom, mode } : null
  const rules = await rulesOf(ctx, week)
  return rules === undefined ? null : { custom: rules || undefined, mode, week }
}

/** Open a lobby. If anybody can join, that means playing whoever already waits for the same kind of game. Both in one step, so that two who look at once find each other. */
export const host = mutation({
  /** `unlisted`: only a friend with the code can join. `code`: the one this host had before, to keep links to it working. */
  args: { token: v.string(), name: v.string(), rules: v.number(), unlisted: v.optional(v.literal(true)), code: v.optional(v.string()), custom: v.optional(v.string()), mode: v.optional(gameMode), week: v.optional(v.number()) },
  handler: async (ctx, { token, name, rules, unlisted, code, ...asked }): Promise<RoomResponse> => {
    const member = newMember(token, name)
    if (await seatOf(ctx, token)) return { status: 'gone' }
    const what = await kindOf(ctx, asked)
    if (!what) return { status: 'past' }
    const kind = { rules, ...what }
    const games = await openOnes(ctx)
    const foe = !unlisted && findSame(games, kind)
    if (foe) return enter(ctx, foe._id, member)
    if (games.length >= maxOpen) return { status: 'busy' }
    let free = code && toCode(code)
    while (!free || (await byCode(ctx, free))) free = [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('')
    return open(ctx, member, { code: free, ...(unlisted && { unlisted }), ...kind })
  },
})

/** Let anybody join a lobby from now on, or only a friend with its code. The first can mean moving to the game of somebody else who is waiting. */
export const admit = mutation({
  args: { token: v.string(), anybody: v.boolean() },
  handler: async (ctx, { token, anybody }): Promise<RoomResponse> => {
    const seat = await seatOf(ctx, token)
    const game = seat && (await ctx.db.get(seat.game))
    if (!game || game.ranked || game.host.token !== token) return { status: 'gone' }
    const { _id, host: { id, name } } = game
    const foe = anybody && game.open && findSame((await openOnes(ctx)).filter((g) => g._id !== _id), game)
    if (foe) {
      await close(ctx, _id)
      return enter(ctx, foe._id, { id, token, name })
    }
    await ctx.db.patch(_id, { unlisted: anybody ? undefined : true })
    return view((await ctx.db.get(_id))!, 'host')
  },
})

type Seeker = Pick<Game, 'rules' | 'picky'> & { rating: number; user: string }
/** Whoever is closest in rating, at the same level unless neither of the two minds. */
async function findFoe(ctx: QueryCtx, me: Seeker) {
  const gap = (g: Game) => Math.abs(me.rating - g.rating!)
  return (await openOnes(ctx, true))
    .filter((g) => g.rules === me.rules && g.host.user !== me.user && (gap(g) <= NEAR || (!me.picky && !g.picky)))
    .sort((a, b) => gap(a) - gap(b))[0]
}

/** Play somebody who is looking for a ranked match too, or wait for the next to look. That takes an account, and at first only somebody at the same level will do. */
export const seek = mutation({
  args: { token: v.string(), name: v.string(), key: v.bytes(), rules: v.number() },
  handler: async (ctx, { token, name, key, rules }): Promise<RoomResponse> => {
    if (key.byteLength > 100) throw new Error('Not a key')
    const user = (await ctx.auth.getUserIdentity())?.subject
    if (!user) return { status: 'account' }
    const member = { ...newMember(token, name), user, key }
    if (await seatOf(ctx, token)) return { status: 'gone' }
    const wish = { rules, rating: (await placeOf(ctx, user)).rating, picky: true as const }
    const foe = await findFoe(ctx, { ...wish, user })
    return foe ? enter(ctx, foe._id, member) : open(ctx, member, { ranked: true, ...wish })
  },
})

/** Nobody at the same level has turned up: from now on, play anybody. That can mean moving to the game of somebody else who is waiting. */
export const widen = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }): Promise<RoomResponse> => {
    const seat = await seatOf(ctx, token)
    const game = seat && (await ctx.db.get(seat.game))
    if (!game || game.host.token !== token) return { status: 'gone' }
    if (!game.open) return view(game, 'host')
    const { _id, host: { id, name, key, user }, rules, rating } = game
    const foe = await findFoe(ctx, { rules, rating: rating!, user: user! })
    if (foe) {
      await close(ctx, _id)
      return enter(ctx, foe._id, { id, token, name, key, user })
    }
    await ctx.db.patch(_id, { picky: undefined })
    return view((await ctx.db.get(_id))!, 'host')
  },
})

/** Connected: a ranked match starts, with a seed that neither player could choose, once both are. */
export const ready = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const found = await seatOf(ctx, token)
    const game = found && (await ctx.db.get(found.game))
    const role = roleOf(game, token)
    if (!game || !role || !isRanked(game) || game.match) return
    const other = role === 'host' ? game.guest! : game.host
    await ctx.db.patch(game._id, { [role]: { ...game[role]!, ready: true }, ...(other.ready && { match: await start(ctx, game.host, game.guest!) }) })
  },
})

export const join = mutation({
  args: { id: v.id('games'), token: v.string(), name: v.string() },
  handler: async (ctx, { id, token, name }): Promise<RoomResponse> => {
    const guest = newMember(token, name)
    const game = await ctx.db.get(id)
    if (!game || game.ranked) return { status: 'gone' }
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
  /** `lost`: not by choice, but because nothing is heard from the other player any more. `proof`: the other player's signature on the match, or `null` without one. */
  args: { token: v.string(), match: v.optional(v.id('matches')), lost: v.optional(v.boolean()), proof: v.optional(v.union(v.null(), v.object({ film: v.bytes(), signature: v.bytes() }))) },
  handler: async (ctx, { token, match, lost, proof }) => {
    const seat = await seatOf(ctx, token)
    const game = seat && (await ctx.db.get(seat.game))
    // Whoever doesn't name the match has never heard of it.
    const id = match ?? game?.match
    if (id) await breakOff(ctx, id, token, lost ? 'lost' : 'quit', match ? proof : null)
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
    const guest = await seen(game.guest?.token)
    if (game.match && host > silent !== guest > silent) await breakOff(ctx, game.match, (host > silent ? game.guest! : game.host).token, 'silent')
    if (host <= silent) return close(ctx, id)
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

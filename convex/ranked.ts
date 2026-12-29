/** Ranked matches: checks who won, keeps the ratings and lists the best players. */
import { v } from 'convex/values'
import { carry, change, leagueOf, MEETINGS, PLACEMENT, seasonOf, START } from '../src/core/rank'
import { Match, ONLINE, RULES } from '../src/core/sim'
import { fromFilm, signed, type Proof } from '../src/net/witness'
import type { Leagues, Standing, Verdict } from '../src/net/room'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'

export type Side = 'host' | 'guest'
type Ranked = Doc<'matches'>
type Member = Doc<'games'>['host']
const otherSide = (side: Side): Side => (side === 'host' ? 'guest' : 'host')
const sideOf = (match: Ranked | null, token: string): Side | null =>
  match?.host.token === token ? 'host' : match?.guest.token === token ? 'guest' : null

/** Time for a player to answer when the other breaks off: with the finished match, or by saying that it was not them. */
const answerMs = 15_000
/** Somebody who is silent here can still be playing. Then the finished match arrives within this time. */
const silentMs = 300_000
const filmMs = 30 * 24 * 60 * 60_000
const dayMs = 24 * 60 * 60_000
const listed = 100

/** One player says that the match never began, and nothing shows that it did for both. */
const neverBegan = ({ broken }: Ranked) => broken.some((b) => b.begun === false) && !broken.some((b) => b.begun)

/** From the last season in which they played. */
const playerOf = (ctx: QueryCtx, user: string) =>
  ctx.db.query('players').withIndex('by_user', (q) => q.eq('user', user)).order('desc').first()

export async function start(ctx: MutationCtx, host: Member, guest: Member) {
  const contender = async ({ token, name, key, user }: Member) => {
    const { rating, played } = await placeOf(ctx, user!)
    return { token, name, key: key!, user: user!, ...(played >= PLACEMENT && { league: leagueOf(rating) }) }
  }
  const pair = [host.user!, guest.user!].sort().join(' ')
  const today = await ctx.db.query('matches').withIndex('by_pair', (q) => q.eq('pair', pair).gt('_creationTime', Date.now() - dayMs)).collect()
  const counts = today.filter((m) => m.counts && m.result?.winner !== 'void' && !neverBegan(m)).length < MEETINGS
  const seed = crypto.getRandomValues(new Int32Array(1))[0]
  return ctx.db.insert('matches', { host: await contender(host), guest: await contender(guest), pair, seed, rules: RULES, counts, broken: [] })
}

async function rate(ctx: MutationCtx, { user, name }: Ranked['host'], rating: number, won: boolean) {
  const season = seasonOf(Date.now())
  const last = await playerOf(ctx, user)
  const old = last?.season === season ? last : null
  const next = { user, season, name, rating, won: (old?.won ?? 0) + Number(won), lost: (old?.lost ?? 0) + Number(!won) }
  const player = { ...next, placed: next.won + next.lost >= PLACEMENT }
  if (old) await ctx.db.patch(old._id, player)
  else await ctx.db.insert('players', player)
}

/** With `nobody`, both lose. A `void` match never happened. */
async function settle(ctx: MutationCtx, match: Ranked, winner: Side | 'nobody' | 'void', film?: ArrayBuffer) {
  const changes = { host: 0, guest: 0 }
  if (match.counts && winner !== 'void') {
    const place = { host: await placeOf(ctx, match.host.user), guest: await placeOf(ctx, match.guest.user) }
    for (const side of ['host', 'guest'] as const) {
      changes[side] = change(place[side], place[otherSide(side)].rating, side === winner)
      await rate(ctx, match[side], place[side].rating + changes[side], side === winner)
    }
  }
  await ctx.db.patch(match._id, { result: { winner, ...changes }, film })
  if (film) await ctx.scheduler.runAfter(filmMs, internal.ranked.forgetFilm, { id: match._id })
}
export const forgetFilm = internalMutation({
  args: { id: v.id('matches') },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get(id)) await ctx.db.patch(id, { film: undefined })
  },
})

/** The finished match with the other player's signature on all of it. It is played again here to see who won. */
export const report = mutation({
  args: { match: v.id('matches'), token: v.string(), film: v.bytes(), signature: v.bytes() },
  handler: async (ctx, { match: id, token, film, signature }) => {
    const match = await ctx.db.get(id)
    const side = sideOf(match, token)
    if (!match || !side || match.result || match.rules !== RULES) return
    const inputs = fromFilm(film)
    if (!inputs || !(await signed(match[otherSide(side)].key, id, film, signature))) return
    const replay = new Match(match.seed, ONLINE)
    for (const [host, guest] of inputs) replay.step(host, guest)
    if (replay.winner === null || replay.tick !== inputs.length) return
    await settle(ctx, match, replay.winner ? 'guest' : 'host', film)
  },
})

/** One player says that the match is over before its end. Nothing is decided until the other has had time to answer. `proof` is `null` if the match has not begun for both, as far as they know. */
export async function breakOff(ctx: MutationCtx, id: Id<'matches'>, token: string, how: 'quit' | 'lost' | 'silent', proof?: Proof | null) {
  const match = await ctx.db.get(id)
  const side = sideOf(match, token)
  if (!match || !side || match.result) return
  const known = match.broken.find((b) => b.side === side)
  if (known && known.how !== 'silent') return
  const begun = proof ? await signed(match[otherSide(side)].key, id, proof.film, proof.signature) : proof === null ? false : undefined
  await ctx.db.patch(id, { broken: [...match.broken.filter((b) => b.side !== side), { side, how, begun }] })
  await ctx.scheduler.runAfter(how === 'silent' ? silentMs : answerMs, internal.ranked.decide, { id })
}

/**
 * A match that never began for one of them counts for neither. Otherwise, whoever left
 * has lost. If one player lost sight of the other and the other has nothing to say, the
 * other has lost too. If both say so there is no telling whose doing it was, and both
 * lose: a broken connection must never be better than a defeat.
 */
export const decide = internalMutation({
  args: { id: v.id('matches') },
  handler: async (ctx, { id }) => {
    const match = await ctx.db.get(id)
    if (!match || match.result) return
    if (neverBegan(match)) return settle(ctx, match, 'void')
    const loser = (match.broken.find((b) => b.how === 'quit') ?? match.broken.find((b) => b.how === 'silent'))?.side
    if (loser) return settle(ctx, match, otherSide(loser))
    if (match.broken.length === 2) return settle(ctx, match, 'nobody')
    await settle(ctx, match, match.broken[0].side)
  },
})

const standing = ({ name, rating, won, lost, placed }: Doc<'players'>): Standing => ({
  name, won, lost, ...(placed ? { rating, league: leagueOf(rating) } : { placing: PLACEMENT - won - lost }),
})

/** What a player may know about their match: its seed, both leagues when it began, and its result once there is one. */
export const follow = query({
  args: { match: v.id('matches'), token: v.string() },
  handler: async (ctx, { match: id, token }): Promise<{ seed: number; counts: boolean; leagues: Leagues; verdict?: Verdict } | null> => {
    const match = await ctx.db.get(id)
    const side = sideOf(match, token)
    if (!match || !side) return null
    const { seed, result } = match
    const counts = match.counts && result?.winner !== 'void'
    const player = result && (await playerOf(ctx, match[side].user))
    const leagues = { you: match[side].league, foe: match[otherSide(side)].league }
    return { seed, counts, leagues, ...(result && { verdict: { won: result.winner === side, change: result[side], ...(result.winner === 'void' && { void: true as const }), ...(player && { you: standing(player) }) } }) }
  },
})

/** An account's rating, or what it will start from, and how many ranked matches it has played this season. */
export async function placeOf(ctx: QueryCtx, user: string) {
  const last = await playerOf(ctx, user)
  if (last?.season === seasonOf(Date.now())) return { rating: last.rating, played: last.won + last.lost }
  return { rating: last ? carry(last.rating) : START, played: 0 }
}

/** The best players of a season, and whoever asks if they have an account. */
export const board = query({
  args: { season: v.number() },
  handler: async (ctx, { season }): Promise<{ top: (Standing & { you: boolean })[]; you: Standing | null }> => {
    const user = (await ctx.auth.getUserIdentity())?.subject
    const top = await ctx.db.query('players').withIndex('by_rating', (q) => q.eq('season', season).eq('placed', true)).order('desc').take(listed)
    const you = user && (await ctx.db.query('players').withIndex('by_user', (q) => q.eq('user', user).eq('season', season)).unique())
    return { top: top.map((p) => ({ ...standing(p), you: p.user === user })), you: !user ? null : you ? standing(you) : { name: '', won: 0, lost: 0, placing: PLACEMENT } }
  },
})

import { Webhook } from 'standardwebhooks'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { Bot, LEVELS } from '../src/core/bots'
import { carry, MEETINGS, PLACEMENT, seasonKey, seasonOf, seasonsUntil, START } from '../src/core/rank'
import { Match, ONLINE, RULES, type Input } from '../src/core/sim'
import { leaseMs, type Room } from '../src/net/room'
import { newKeys, publicKey, sign, toFilm } from '../src/net/witness'
import { database } from './convex'

const { games, ranked } = api
type Match_ = Id<'matches'>
let db: ReturnType<typeof database>
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2027, 1, 1) })
  db = database()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

const names = { ada: 'Red Otter', bo: 'Blue Hippopotamus', cy: 'Teal Falcon' }
type Who = keyof typeof names
/** Somebody looks for a ranked match. */
async function seek(who: Who, account: string = who) {
  const token = crypto.randomUUID()
  const keys = await newKeys()
  const room = (await db.withIdentity({ subject: account }).mutation(games.seek, { token, name: names[who], rules: RULES, key: await publicKey(keys) })) as Room
  return { token, keys, room, id: room.id as Id<'games'> }
}
type Player = Awaited<ReturnType<typeof seek>>
const widen = async ({ token }: Player) => (await db.mutation(games.widen, { token })) as Room
const rated = (who: Who, rating: number, won = 5) => db.run((ctx) => ctx.db.insert('players', { user: who, season: seasonOf(Date.now()), name: names[who], rating, won, lost: 5, placed: true }))
/** Two players who are connected, the host first, whatever their level. */
async function meet(host: Who = 'ada', guest: Who = 'bo') {
  const a = await seek(host), b = await seek(guest)
  await widen(a)
  await widen(b)
  await db.mutation(games.ready, { token: a.token })
  await db.mutation(games.ready, { token: b.token })
  const room = (await db.query(games.watch, { id: a.id, token: a.token })) as Room
  return { a, b, match: room.ranked!.match as Match_ }
}
const see = (match: Match_, { token }: Player) => db.query(ranked.follow, { match, token })
const quit = (match: Match_, { token }: Player, lost = false) => db.mutation(games.leave, { token, match, lost })
/** A strong bot against a weak one, from the match's own seed. */
function play(seed: number, winner: 'host' | 'guest') {
  const match = new Match(seed, ONLINE)
  const bots = [new Bot(LEVELS[winner === 'host' ? 6 : 0], 0, 1), new Bot(LEVELS[winner === 'host' ? 0 : 6], 1, 2)]
  const inputs: [Input, Input][] = []
  while (match.winner === null) {
    inputs.push([bots[0].think(match), bots[1].think(match)])
    match.step(...inputs[inputs.length - 1])
  }
  return toFilm(inputs, false)
}
async function finish(winner: 'host' | 'guest', host?: Who, guest?: Who) {
  const { a, b, match } = await meet(host, guest)
  const film = play((await see(match, a))!.seed, winner)
  await db.mutation(ranked.report, { match, token: a.token, film, signature: await sign(b.keys, match, film) })
  const verdicts = [(await see(match, a))!.verdict, (await see(match, b))!.verdict]
  await quit(match, a)
  return verdicts
}
const pass = async (ms: number) => {
  vi.advanceTimersByTime(ms)
  await db.finishInProgressScheduledFunctions()
}

it('ranks a match between two accounts, and moves a new player further than a settled one', async () => {
  await rated('bo', 1000)
  const [won, lost] = await finish('host')
  expect(won).toMatchObject({ won: true, change: 32, you: { name: 'Red Otter', won: 1, lost: 0, placing: PLACEMENT - 1 } })
  expect(lost).toMatchObject({ won: false, change: -12, you: { rating: 988, won: 5, lost: 6 } })
})
it('tells both players the ranks they began with, if they were placed', async () => {
  await rated('bo', 1049)
  const { a, b, match } = await meet()
  await quit(match, a)
  await pass(16_000)
  expect((await see(match, b))!.verdict!.you!.league).toBe('Procyon')
  expect((await see(match, a))!.leagues).toEqual({ foe: 'Sol' })
  expect((await see(match, b))!.leagues).toEqual({ you: 'Sol' })
})
it('lets nobody gain by trading wins', async () => {
  await rated('ada', 1000)
  await rated('bo', 1000)
  await finish('host')
  const [ada, bo] = await finish('guest')
  expect([ada!.you!.rating, bo!.you!.rating]).toEqual([999, 1001])
})

it('takes an account to find a ranked match, and never ranks one between friends', async () => {
  expect(await db.mutation(games.seek, { token: crypto.randomUUID(), name: names.cy, rules: RULES, key: new ArrayBuffer(65) })).toEqual({ status: 'account' })
  const host = (await db.withIdentity({ subject: 'ada' }).mutation(games.host, { rules: RULES, token: crypto.randomUUID(), name: names.ada })) as Room
  expect(await db.withIdentity({ subject: 'bo' }).mutation(games.join, { id: host.id as Id<'games'>, token: crypto.randomUUID(), name: names.bo })).not.toHaveProperty('ranked')
})

it('keeps whoever looks for a ranked match off the list of games', async () => {
  const { id } = await seek('ada')
  expect(await db.query(games.list, {})).toEqual([])
  expect(await db.mutation(games.join, { id, token: crypto.randomUUID(), name: names.bo })).toEqual({ status: 'gone' })
})

it('looks for the closest player at the same level', async () => {
  await rated('ada', 1000)
  await rated('cy', 1200)
  await rated('bo', 1110)
  await seek('ada')
  await seek('cy')
  expect((await seek('bo')).room).toHaveProperty('foe.name', names.cy)
})

it('brings together players at different levels once both have looked for long enough, for few points', async () => {
  await rated('ada', 1000)
  await rated('cy', 1400)
  const ada = await seek('ada'), cy = await seek('cy')
  expect(await widen(ada)).not.toHaveProperty('foe')
  expect(await widen(cy)).toMatchObject({ id: ada.id, foe: { name: names.ada }, ranked: {} })
  await db.mutation(games.ready, { token: ada.token })
  await db.mutation(games.ready, { token: cy.token })
  const { ranked: found } = (await db.query(games.watch, { id: ada.id, token: ada.token })) as Room
  const match = found!.match as Match_
  await quit(match, ada)
  await pass(16_000)
  expect((await see(match, ada))!.verdict!.change).toBe(-2)
})

it('finds whoever began to look while somebody was there who then left', async () => {
  await rated('ada', 1500)
  const ada = await seek('ada')
  await widen(ada)
  const bo = await seek('bo')
  await widen(bo)
  const cy = await seek('cy')
  await widen(cy)
  await db.mutation(games.leave, { token: bo.token })
  expect(await widen(ada)).toMatchObject({ id: cy.id, foe: { name: names.cy } })
})

it('never brings an account together with itself, or with other rules', async () => {
  await seek('ada')
  expect((await seek('cy', 'ada')).room).not.toHaveProperty('foe')
  expect(await db.withIdentity({ subject: 'bo' }).mutation(games.seek, { token: crypto.randomUUID(), name: names.bo, rules: RULES + 1, key: new ArrayBuffer(65) })).not.toHaveProperty('foe')
})

it('turns down a match that the other player has not signed, or not like this', async () => {
  const { a, b, match } = await meet()
  const film = play((await see(match, a))!.seed, 'host')
  const report = (sent: ArrayBuffer, signature: ArrayBuffer) => db.mutation(ranked.report, { match, token: a.token, film: sent, signature })
  await report(film, await sign(a.keys, match, film))
  const signature = await sign(b.keys, match, film)
  const other = film.slice(0)
  new Uint8Array(other)[1] ^= 1
  await report(other, signature)
  const part = film.slice(0, film.byteLength / 2)
  await report(part, await sign(b.keys, match, part))
  expect(await see(match, a)).not.toHaveProperty('verdict')
  await report(film, signature)
  expect(await see(match, a)).toHaveProperty('verdict.won', true)
})

for (const [name, how, change] of [
  ['whoever leaves loses', async (m: Match_, a: Player, b: Player) => { await quit(m, a); await quit(m, b, true) }, [-32, 32]],
  ['whoever goes silent loses', async (m: Match_, _: Player, b: Player) => { await quit(m, b, true) }, [-32, 32]],
  ['both lose if each says that the other is gone', async (m: Match_, a: Player, b: Player) => { await quit(m, a, true); await quit(m, b, true) }, [-32, -32]],
] as const)
  it(`before the end, ${name}`, async () => {
    const { a, b, match } = await meet()
    await how(match, a, b)
    expect(await see(match, a)).not.toHaveProperty('verdict')
    await pass(16_000)
    expect([(await see(match, a))!.verdict!.change, (await see(match, b))!.verdict!.change]).toEqual(change)
  })

/** Leave with the other player's signature on the match, as proof that it had begun for them. */
const leave = async (match: Match_, { token }: Player, foe: Player | null, film = new ArrayBuffer(0)) =>
  db.mutation(games.leave, { token, match, lost: true, proof: foe && { film, signature: await sign(foe.keys, match, film) } })

it('counts a match that never began for one of the two for neither', async () => {
  for (let i = 0; i < MEETINGS + 1; i++) {
    const { a, b, match } = await meet()
    // One never heard of the match, and the other has no signature from them.
    await db.mutation(games.leave, { token: b.token, lost: true })
    await leave(match, a, null)
    if (i % 2) await pass(16_000)
    if (i % 2) expect([(await see(match, a))!.verdict, (await see(match, b))!.verdict]).toEqual(Array(2).fill({ won: false, change: 0, void: true }))
  }
  expect(await db.run((ctx) => ctx.db.query('players').collect())).toEqual([])
  expect((await finish('host'))[0]).toMatchObject({ change: 32, you: { placing: PLACEMENT - 1 } })
})

for (const [name, claim] of [
  ['that the match never began', (m: Match_, b: Player) => db.mutation(games.leave, { token: b.token, match: m, proof: null })],
  ['nothing about the match', (_: Match_, b: Player) => db.mutation(games.leave, { token: b.token })],
  ['that it never began, with a signature of their own', (m: Match_, b: Player) => leave(m, b, b).then(() => {})],
] as const)
  it(`believes the signature of whoever leaves and says ${name}`, async () => {
    const { a, b, match } = await meet()
    await claim(match, b)
    await leave(match, a, b, new ArrayBuffer(240))
    await pass(16_000)
    expect((await see(match, b))!.verdict).toMatchObject({ won: false, change: -32 })
  })

it('lets a finished match overrule somebody who left at the end', async () => {
  const { a, b, match } = await meet()
  const film = play((await see(match, a))!.seed, 'guest')
  await quit(match, b)
  await db.mutation(ranked.report, { match, token: b.token, film, signature: await sign(a.keys, match, film) })
  await pass(16_000)
  expect((await see(match, b))!.verdict!.won).toBe(true)
})

it('counts a player who vanished from the website as gone', async () => {
  const { a, b, match } = await meet()
  for (let t = 0; t < leaseMs + 330_000; t += 10_000) {
    await db.mutation(games.beat, { token: b.token })
    await pass(10_000)
  }
  expect([(await see(match, a))!.verdict!.won, (await see(match, b))!.verdict!.won]).toEqual([false, true])
})

it('only counts the first matches of a day between the same two', async () => {
  for (let i = 0; i < MEETINGS; i++) expect((await finish('host'))[0]!.change).toBeGreaterThan(0)
  expect(await finish('host')).toMatchObject([{ change: 0 }, { change: 0 }])
  expect((await finish('host', 'ada', 'cy'))[0]!.change).toBeGreaterThan(0)
  vi.advanceTimersByTime(25 * 60 * 60_000)
  expect((await finish('host'))[0]!.change).toBeGreaterThan(0)
})

it('lists players once they are placed, the best first', async () => {
  const board = (who: Who) => db.withIdentity({ subject: who }).query(ranked.board, { season: seasonOf(Date.now()) })
  await finish('host')
  expect(await board('ada')).toMatchObject({ top: [], you: { placing: PLACEMENT - 1 } })
  for (let i = 1; i < PLACEMENT; i++) {
    vi.advanceTimersByTime(25 * 60 * 60_000)
    await finish('host')
  }
  const { top, you } = await board('ada')
  expect(top.map((p) => [p.name, p.won, p.lost, p.you])).toEqual([['Red Otter', PLACEMENT, 0, true], ['Blue Hippopotamus', 0, PLACEMENT, false]])
  expect(top[0].rating! - START).toBe(START - top[1].rating!)
  expect(you).toMatchObject({ rating: top[0].rating, league: 'Procyon' })
  expect(JSON.stringify(top)).not.toMatch(/ada|"bo"/)
})

it('starts a season halfway back, with an empty leaderboard, and keeps the last one', async () => {
  await rated('ada', 1300)
  const old = seasonOf(Date.now())
  vi.setSystemTime(Date.UTC(2027, 3, 1))
  const board = (season: number) => db.withIdentity({ subject: 'ada' }).query(ranked.board, { season })
  expect(await board(seasonOf(Date.now()))).toMatchObject({ top: [], you: { placing: PLACEMENT } })
  await rated('bo', carry(1300))
  const [won] = await finish('host')
  expect(won).toMatchObject({ change: 32, you: { won: 1, lost: 0, placing: PLACEMENT - 1 } })
  expect(await board(old)).toMatchObject({ top: [{ rating: 1300, league: 'Rigel', you: true }], you: { rating: 1300, league: 'Rigel' } })
})

it('starts the first season with the first ranked match, before the year does', () => {
  const at = (...day: [number, number, number]) => seasonOf(Date.UTC(...day))
  expect(at(2026, 11, 29)).toBe(at(2027, 2, 31))
  expect(at(2027, 3, 1)).toBe(at(2027, 2, 31) + 1)
})
it('lists every season so far, the latest first', () => {
  expect(seasonsUntil(Date.UTC(2026, 11, 29)).map(seasonKey)).toEqual(['2027-1'])
  expect(seasonsUntil(Date.UTC(2028, 1, 1)).map(seasonKey)).toEqual(['2028-1', '2027-4', '2027-3', '2027-2', '2027-1'])
})

/** What Clerk sends when an account is deleted. */
function deleted(user: string, secret = btoa('the secret')) {
  const body = JSON.stringify({ type: 'user.deleted', data: { id: user } }), now = new Date()
  return db.fetch('/clerk-events', { method: 'POST', body, headers: { 'svix-id': '1', 'svix-timestamp': `${Math.floor(now.getTime() / 1000)}`, 'svix-signature': new Webhook(secret).sign('1', now, body) } })
}
const kept = () => db.run(async (ctx) => JSON.stringify([await ctx.db.query('players').collect(), await ctx.db.query('matches').collect(), await ctx.db.query('games').collect(), await ctx.db.query('saves').collect()], (_, v) => (typeof v === 'bigint' ? `${v}` : v)))

it('deletes everything that is kept with an account, and nothing else', async () => {
  vi.stubEnv('CLERK_WEBHOOK_SIGNING_SECRET', btoa('the secret'))
  await finish('host')
  await finish('guest', 'bo', 'cy')
  await seek('ada')
  for (const user of ['ada', 'bo']) await db.withIdentity({ subject: user }).mutation(api.saves.sync, { user })
  expect(await kept()).toContain('"ada"')
  expect((await deleted('ada')).status).toBe(204)
  expect(await kept()).not.toContain('"ada"')
  expect(await kept()).not.toContain(names.ada)
  expect(await db.run((ctx) => ctx.db.query('players').collect())).toHaveLength(2)
  expect(await db.run((ctx) => ctx.db.query('matches').collect())).toHaveLength(1)
  expect(await db.run((ctx) => ctx.db.query('saves').collect())).toHaveLength(1)
  // A page that is still open looks for a match once more.
  await seek('ada')
  await pass(120_000)
  expect(await kept()).not.toContain('"ada"')
})

it('deletes nothing unless Clerk has signed it', async () => {
  vi.stubEnv('CLERK_WEBHOOK_SIGNING_SECRET', btoa('the secret'))
  await finish('host')
  expect((await deleted('ada', btoa('another'))).status).toBe(400)
  expect(await kept()).toContain('"ada"')
})

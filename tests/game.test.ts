import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { HOLIDAYS, TURNS } from '../src/core/weekly'
import { leaseMs, toCode, type GameMode, type Room } from '../src/net/room'
import { database } from './convex'

const { games } = api
const host = '11111111-1111-4111-8111-111111111111'
const guest = '22222222-2222-4222-8222-222222222222'
const third = '33333333-3333-4333-8333-333333333333'

let db: ReturnType<typeof database>
let id: Id<'games'>
const join = (token: string) => db.mutation(games.join, { id, token, name: 'Red Otter' })
const see = (token: string) => db.query(games.watch, { id, token })
const list = () => db.query(games.list, {})
/** Time goes by, in which only some of the players are still there. */
async function pass(ms: number, ...here: string[]) {
  for (let t = 0; t < ms; t += 10_000) {
    for (const token of here) await db.mutation(games.beat, { token })
    vi.advanceTimersByTime(10_000)
    await db.finishInProgressScheduledFunctions()
  }
}

beforeEach(async () => {
  vi.useFakeTimers()
  db = database()
  id = ((await db.mutation(games.host, { token: host, name: 'Blue Hippopotamus', rules: 1 })) as Room).id as Id<'games'>
})
afterEach(() => vi.useRealTimers())

it('lists a game until somebody joins, and again once they leave', async () => {
  const listed = [{ id, name: 'Blue Hippopotamus' }]
  expect(await list()).toEqual(listed)
  await join(guest)
  expect(await list()).toEqual([])
  await db.mutation(games.leave, { token: guest })
  expect(await list()).toEqual(listed)
})

describe('a lobby', () => {
  type Kind = { custom?: string; mode?: GameMode; rules?: number }
  const open = (token: string, more: Kind & { unlisted?: true } = {}) => db.mutation(games.host, { token, name: 'Red Otter', rules: 1, ...more }) as Promise<Room>
  const admit = (token: string, anybody: boolean) => db.mutation(games.admit, { token, anybody }) as Promise<Room>
  beforeEach(() => db.mutation(games.leave, { token: host }))

  it('brings two together who look at once, and leaves the third waiting', async () => {
    const rooms = await Promise.all([guest, third].map((token) => open(token)))
    expect(rooms[0].id).toBe(rooms[1].id)
    expect(rooms.map((room) => !!room.foe).sort()).toEqual([false, true])
    expect((await open(host)).foe).toBeUndefined()
  })
  it.each<[string, Kind]>([
    ['other rules', { custom: 'points:3' }],
    ['the weekly challenge', { custom: 'walls:off', mode: 'weekly' }],
    ['another version', { rules: 2 }],
  ])('never brings together somebody who wants %s', async (_, more) => {
    await open(guest)
    expect((await open(third, more)).foe).toBeUndefined()
    expect((await admit(third, true)).foe).toBeUndefined()
  })
  it('finds the same rules however they are written', async () => {
    const { id } = await open(guest, { custom: 'points:3, stamina:off' })
    expect(await open(third, { custom: 'stamina:off, points:3, ball:warp' })).toMatchObject({ id, custom: 'points:3, stamina:off' })
  })
  it('stays the same when anybody can join it, and when they no longer can', async () => {
    const { id, code } = await open(guest, { unlisted: true })
    expect(await list()).toEqual([])
    expect(await admit(guest, true)).toMatchObject({ id, code })
    expect(await list()).toMatchObject([{ id }])
    expect(await admit(guest, false)).toMatchObject({ id, code })
    expect(await list()).toEqual([])
    expect((await open(third)).foe).toBeUndefined()
    expect(await db.query(games.invitation, { code: code! })).toMatchObject({ id, open: true })
  })
  it.each(['first', 'second'])('finds the other once anybody can join both, if the %s is the last to say so', async (last) => {
    const kind = { custom: 'points:3', unlisted: true as const }
    await open(guest, kind)
    await open(third, kind)
    const [early, late] = last === 'first' ? [third, guest] : [guest, third]
    const { id } = await admit(early, true)
    expect(await admit(late, true)).toMatchObject({ id, foe: { name: 'Red Otter' } })
    expect(await list()).toEqual([])
  })
  it('finds whoever began to wait while it had a player who then left', async () => {
    const { id } = await open(host)
    await open(guest)
    const waits = await open(third)
    await db.mutation(games.leave, { token: guest })
    expect(waits.id).not.toBe(id)
    expect(await admit(host, true)).toMatchObject({ id: waits.id, foe: {} })
  })
  it('keeps the player it has when its host decides who can join', async () => {
    const { id } = await open(host)
    await open(guest)
    expect(await admit(host, false)).toMatchObject({ id, foe: {} })
    await db.mutation(games.leave, { token: guest })
    expect(await list()).toEqual([])
  })
  it('is only for its host to change', async () => {
    await open(host)
    await open(guest)
    expect(await admit(guest, false)).toEqual({ status: 'gone' })
    expect(await admit(third, true)).toEqual({ status: 'gone' })
  })
})

it('leads a friend to a game that is not on the list', async () => {
  const { id, code } = (await db.mutation(games.host, { token: third, name: 'Teal Falcon', rules: 1, unlisted: true })) as Room
  expect(await list()).toHaveLength(1)
  const invitation = () => db.query(games.invitation, { code: code! })
  expect(await invitation()).toEqual({ id, name: 'Teal Falcon', open: true })
  expect(await db.mutation(games.join, { id: id as Id<'games'>, token: guest, name: 'Red Otter' })).not.toHaveProperty('code')
  expect(await invitation()).toMatchObject({ open: false })
  await db.mutation(games.leave, { token: third })
  expect(await invitation()).toBeNull()
})

it('tells everybody what a custom game changes before they join', async () => {
  const { id, code, custom } = (await db.mutation(games.host, { token: third, name: 'Teal Falcon', rules: 1, custom: 'stamina:off, points:3, <b>:x, ball:warp' })) as Room
  expect(custom).toBe('points:3, stamina:off')
  expect(await list()).toContainEqual({ id, name: 'Teal Falcon', custom })
  expect(await db.query(games.invitation, { code: code! })).toMatchObject({ custom })
  expect(await db.mutation(games.join, { id: id as Id<'games'>, token: guest, name: 'Red Otter' })).toMatchObject({ custom })
})

it.each([...TURNS, ...HOLIDAYS])('tells everybody that a game of $name is a weekly challenge, if it is', async ({ custom: rules }) => {
  const hosting = async (token: string, custom: string) => (await db.mutation(games.host, { token, name: 'Teal Falcon', rules: 1, custom, mode: 'weekly' })) as Room
  const { id, code, custom, mode } = await hosting(third, rules)
  expect([custom, mode]).toEqual([rules, 'weekly'])
  expect(await list()).toContainEqual({ id, name: 'Teal Falcon', custom, mode })
  expect(await db.query(games.invitation, { code: code! })).toMatchObject({ custom, mode })
  expect(await db.mutation(games.join, { id: id as Id<'games'>, token: guest, name: 'Red Otter' })).toMatchObject({ custom, mode })
  expect(await hosting('44444444-4444-4444-8444-444444444444', 'walls:off, points:3')).not.toHaveProperty('mode')
})

it.each(HOLIDAYS)('opens no custom game with what $name brings', async ({ custom }) => {
  const host = async (mode?: 'weekly') => ((await db.mutation(games.host, { token: third, name: 'Teal Falcon', rules: 1, custom: `${custom}, spin:wild`, ...(mode && { mode }) })) as Room).custom
  for (const mode of [undefined, 'weekly'] as const) {
    expect(await host(mode)).not.toContain('event')
    await db.mutation(games.leave, { token: third })
  }
})

it('keeps the code of a game that is put up again, unless somebody else has it', async () => {
  const again = async (code: string, token: string) => ((await db.mutation(games.host, { token, name: 'Teal Falcon', rules: 1, code })) as Room).code
  const { code } = (await see(host)) as Room
  expect(await again(code!, third)).not.toBe(code)
  await db.mutation(games.leave, { token: host })
  expect(await again(code!, host)).toBe(code)
})

it('reads a code from what somebody types or pastes', () => {
  expect(['KMRTV', ' kmr-tv ', 'https://opposition.stayputgames.com/play?join=KMRTV', 'KMRT', 'HELLO'].map(toCode)).toEqual(['KMRTV', 'KMRTV', 'KMRTV', null, null])
})

it('takes a game off the list when its host leaves', async () => {
  await db.mutation(games.leave, { token: host })
  expect(await list()).toEqual([])
  expect(await join(guest)).toEqual({ status: 'gone' })
})

it('keeps a game for as long as its host is there, and no longer', async () => {
  await pass(leaseMs * 3, host)
  expect(await list()).toHaveLength(1)
  await pass(leaseMs + 10_000)
  expect(await list()).toEqual([])
})

it('shows both players each other and passes on what they need to connect', async () => {
  await join(guest)
  await db.mutation(games.signal, { id, token: guest, sdp: 'v=0 offer' })
  await db.mutation(games.signal, { id, token: host })
  const seen = [await see(host), await see(guest)]
  expect(seen).toMatchObject([
    { foe: { name: 'Red Otter', signal: { sdp: 'v=0 offer' } } },
    { foe: { name: 'Blue Hippopotamus', signal: { relay: true } } },
  ])
  expect(JSON.stringify(seen)).not.toMatch(new RegExp(`${host}|${guest}`))
})

it('has room for two', async () => {
  await join(guest)
  expect(await join(third)).toEqual({ status: 'full' })
  expect(await see(third)).toEqual({ status: 'gone' })
  await db.mutation(games.signal, { id, token: third, sdp: 'v=0 intruder' })
  await db.mutation(games.leave, { token: third })
  expect(await see(host)).toMatchObject({ foe: { name: 'Red Otter' } })
  expect(await see(host)).not.toHaveProperty('foe.signal')
})

it('gives the place of a guest who went silent to the next', async () => {
  await join(guest)
  await db.mutation(games.signal, { id, token: host, sdp: 'v=0 answer' })
  await pass(leaseMs + 10_000, host)
  const room = await join(third)
  expect(room).toMatchObject({ foe: { name: 'Blue Hippopotamus' } })
  expect(room).not.toHaveProperty('foe.signal')
  expect(await see(guest)).toEqual({ status: 'gone' })
})

it('only takes names from the game', async () => {
  await expect(db.mutation(games.host, { token: third, name: 'Rude Otter', rules: 1 })).rejects.toThrow()
})

it('tells the relay which game a player is in', async () => {
  const { self, hostId } = (await join(guest)) as Room
  expect(await db.query(games.seat, { token: guest })).toEqual({ room: id, id: self, hostId })
  expect(await db.query(games.seat, { token: third })).toBeNull()
})

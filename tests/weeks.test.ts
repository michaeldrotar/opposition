import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { CHALLENGES, WEEK, weekAt, type Week } from '../src/core/weekly'
import type { Room } from '../src/net/room'
import { database, recorded } from './convex'

const { games, weeks } = api
let db: ReturnType<typeof database>
const list = () => db.query(weeks.list, {})
const begin = () => db.mutation(weeks.begin, {})
const agoOf = ({ began }: Week) => (weekAt(Date.now()) - began) / WEEK

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2027-03-03T12:00:00Z') })
  db = database()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

describe('the weeks', () => {
  it('are all there from the first visit, however many ask at once, and stay as they are', async () => {
    const began = Date.parse('2027-02-28T00:00:00Z')
    expect(await Promise.all([begin(), begin(), begin()])).toEqual([began, began, began])
    const all = await list()
    expect(all.map(agoOf)).toEqual(Array.from({ length: 13 }, (_, ago) => ago))
    for (const { began: _, ...rule } of all) expect(CHALLENGES).toContainEqual(rule)
    vi.setSystemTime(began + WEEK - 1)
    await begin()
    expect(await list()).toEqual(all)
    vi.setSystemTime(began + WEEK)
    await begin()
    expect(await list()).toEqual([expect.objectContaining({ began: began + WEEK }), ...all.slice(0, 12)])
  })
  it('get what is missing between them', async () => {
    const kept = [await recorded(db, 'Nebula'), await recorded(db, 'Moonwalk', 5)]
    await begin()
    const all = await list()
    expect(all.map(agoOf)).toEqual(Array.from({ length: 13 }, (_, ago) => ago))
    expect([all[0], all[5]]).toEqual(kept)
  })
})

const tokens = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333']
const host = (week: number, custom?: string, token = tokens[0]) => db.mutation(games.host, { token, name: 'Red Otter', rules: 1, custom, mode: 'weekly', week })

describe('a weekly match', () => {
  it.each([0, 1, 12])('can be played %i weeks later', async (ago) => {
    const { custom, began } = await recorded(db, 'Moonwalk', ago)
    expect(await host(began)).toMatchObject({ custom, mode: 'weekly', week: began })
  })
  it('is refused for an older week, or for none', async () => {
    const { began, custom } = await recorded(db, 'Moonwalk', 13)
    for (const week of [began, began + WEEK]) expect(await host(week, custom)).toEqual({ status: 'past' })
  })
  it('goes by the rules that the game still has, and by those of the week, whatever the page believes', async () => {
    const { began } = await recorded(db, 'Nebula', 1, 'net:drifts, zones:gone')
    const nothing = await recorded(db, 'Nebula', 2, 'zones:gone')
    expect(await host(began, 'walls:off')).toMatchObject({ custom: 'net:drifts' })
    const room = (await host(nothing.began, undefined, tokens[1])) as Room
    expect(room).toMatchObject({ mode: 'weekly', week: nothing.began })
    expect(room.custom).toBeUndefined()
    expect(await host(nothing.began, 'zones:gone', tokens[2])).toMatchObject({ id: room.id, foe: { id: room.self } })
  })
})

describe('the earlier weeks', () => {
  const admin = () => db.withIdentity({ subject: 'boss', roles: ['admin'] })

  it('are only for admins', async () => {
    const { began } = await recorded(db, 'Nebula', 13)
    for (const other of [db, db.withIdentity({ subject: 'guest' }), db.withIdentity({ subject: 'other', roles: ['member'] })])
      await expect(other.query(weeks.earlier, { before: began + WEEK })).rejects.toThrow('Only an admin')
  })
  it('come in portions, the newest first, while players get none of them', async () => {
    const all: Week[] = []
    for (let ago = 0; ago < 45; ago++) all.push(await recorded(db, 'Nebula', ago, ago === 20 ? 'zones:gone' : undefined))
    const first = await admin().query(weeks.earlier, { before: all[12].began })
    expect(first).toEqual({ weeks: all.slice(13, 39), more: true })
    expect(await admin().query(weeks.earlier, { before: first.weeks.at(-1)!.began })).toEqual({ weeks: all.slice(39), more: false })
    expect(await list()).toEqual(all.slice(0, 13))
  })
})

describe('an edit', () => {
  const rule = { name: 'Snail race', about: 'Everything is slow.', custom: 'ball:60' }
  const admin = () => db.withIdentity({ subject: 'boss', roles: ['admin'] })

  it('is only for admins', async () => {
    const week = await recorded(db, 'Nebula')
    const others = [db, db.withIdentity({ subject: 'guest' }), db.withIdentity({ subject: 'other', roles: ['member'] }), db.withIdentity({ subject: 'sly', roles: 'admin' })]
    for (const other of others) await expect(other.mutation(weeks.edit, { ...rule, began: week.began })).rejects.toThrow('Only an admin')
    expect(await list()).toEqual([week])
  })
  it('needs no account on this computer, and one anywhere else', async () => {
    const { began } = await recorded(db, 'Nebula')
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://happy-otter-123.convex.cloud')
    await expect(db.mutation(weeks.edit, { ...rule, began })).rejects.toThrow('Only an admin')
    vi.stubEnv('CONVEX_CLOUD_URL', 'http://127.0.0.1:3210')
    await db.mutation(weeks.edit, { ...rule, began })
    expect(await list()).toEqual([{ ...rule, began }])
  })
  it('changes this week or a past one, and keeps only rules that the game has', async () => {
    const weeksNow = [await recorded(db, 'Nebula'), await recorded(db, 'Free fall', 3)]
    await admin().mutation(weeks.edit, { ...rule, began: weeksNow[1].began, custom: 'ball:60, moons:three, event:snow' })
    expect(await list()).toEqual([weeksNow[0], { ...rule, began: weeksNow[1].began }])
    await begin()
    expect((await list())[3]).toEqual({ ...rule, began: weeksNow[1].began })
  })
  it('takes no week that nobody can play, no text without words and none with code', async () => {
    const { began } = await recorded(db, 'Nebula')
    for (const wrong of [{ began: began - WEEK }, { began: began + WEEK }, { name: '' }, { about: '' }, { name: '<b>Nebula' }, { tall: '<img>' }])
      await expect(admin().mutation(weeks.edit, { ...rule, began, ...wrong })).rejects.toThrow()
    expect((await list())[0].name).toBe('Nebula')
  })
  it('gives the new rules to whoever waits, and leaves a match alone until its guest has gone', async () => {
    const { began, custom } = await recorded(db, 'Nebula')
    const room = (await host(began)) as Room
    const see = () => db.query(games.watch, { id: room.id as Id<'games'>, token: tokens[0] })
    await admin().mutation(weeks.edit, { ...rule, began })
    expect(await see()).toMatchObject({ custom: 'ball:60' })
    expect(await host(began, custom, tokens[1])).toMatchObject({ id: room.id, custom: 'ball:60' })
    await admin().mutation(weeks.edit, { ...rule, began, custom: '' })
    expect(await see()).toMatchObject({ custom: 'ball:60' })
    await db.mutation(games.leave, { token: tokens[1] })
    expect(((await see()) as Room).custom).toBeUndefined()
    expect(await host(began, custom, tokens[2])).toMatchObject({ id: room.id })
  })
})

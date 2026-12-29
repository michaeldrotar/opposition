import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from '../convex/_generated/api'
import { CHALLENGES, WEEK, weekAt } from '../src/core/weekly'
import { database, recorded } from './convex'

const { games, weeks } = api
let db: ReturnType<typeof database>
const list = () => db.query(weeks.list, {})
const begin = () => db.mutation(weeks.begin, {})

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2027-03-03T12:00:00Z') })
  db = database()
})
afterEach(() => vi.useRealTimers())

describe('a week', () => {
  it('gets one challenge that never changes, however many ask for it', async () => {
    const began = Date.parse('2027-03-01T10:00:00Z')
    expect(await Promise.all([begin(), begin(), begin()])).toEqual([began, began, began])
    const [week, ...more] = await list()
    expect(more).toEqual([])
    expect(week.began).toBe(began)
    expect(CHALLENGES).toContainEqual({ name: week.name, about: week.about, custom: week.custom, ...(week.tall && { tall: week.tall }) })
    vi.setSystemTime(began + WEEK - 1)
    await begin()
    expect(await list()).toEqual([week])
    vi.setSystemTime(began + WEEK)
    await begin()
    expect(await list()).toEqual([expect.objectContaining({ began: began + WEEK }), week])
  })
  it('belongs to its holiday', async () => {
    vi.setSystemTime(Date.parse('2027-11-01T04:00:00Z'))
    await begin()
    expect(await list()).toMatchObject([{ name: 'Eclipse', season: 'Halloween', cosmetic: 'corona' }])
  })
  it('is listed for as long as it can be played', async () => {
    for (let ago = 0; ago < 16; ago++) await recorded(db, 'Nebula', ago)
    expect((await list()).map(({ began }) => (weekAt(Date.now()) - began) / WEEK)).toEqual(Array.from({ length: 14 }, (_, ago) => ago))
  })
  it('can be given another challenge by the owner, of their choice or any', async () => {
    const broken = await recorded(db, 'Nebula')
    const before = await recorded(db, 'Deep space', 1)
    expect(await db.mutation(internal.weeks.replace, { name: 'Moonwalk' })).toBe('Moonwalk')
    expect(await list()).toEqual([expect.objectContaining({ began: broken.began, name: 'Moonwalk' }), before])
    expect(['Moonwalk', 'Deep space']).not.toContain(await db.mutation(internal.weeks.replace, {}))
    expect(await list()).toHaveLength(2)
    await expect(db.mutation(internal.weeks.replace, { name: 'Nebulla' })).rejects.toThrow('Nebulla')
  })
})

describe('a weekly match', () => {
  const host = (custom: string) => db.mutation(games.host, { token: '11111111-1111-4111-8111-111111111111', name: 'Red Otter', rules: 1, custom, mode: 'weekly' })
  it.each([0, 1, 13])('can be played %i weeks later', async (ago) => {
    const { custom } = await recorded(db, 'Eclipse', ago)
    expect(await host(custom)).toMatchObject({ custom, mode: 'weekly' })
  })
  it('is refused by the rules of an older week, of none, or of one whose rules are gone', async () => {
    const { custom } = await recorded(db, 'Eclipse', 14)
    const gone = await recorded(db, 'Nebula', 1, 'net:drifts, zones:gone')
    for (const rules of [custom, 'walls:off', `${custom}, spin:wild`, gone.custom, 'net:drifts']) expect(await host(rules)).toEqual({ status: 'past' })
  })
})

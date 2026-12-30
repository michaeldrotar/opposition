import { beforeEach, describe, expect, it } from 'vitest'
import { api } from '../convex/_generated/api'
import { customOf } from '../src/core/custom'
import { closest, daysTo, early, eventsOf, HOLIDAYS, holidayOf, lastDay, onAt, type Dated } from '../src/core/holidays'
import { CHALLENGES } from '../src/core/weekly'
import type { Room } from '../src/net/room'
import { database } from './convex'

const at = (time: string) => Date.parse(time)
const dated = (id: string, day: string, starts: string, ends: string): Dated => ({ id, name: id, day, starts: at(starts), ends: at(ends) })
const events = eventsOf([
  dated('new-year', '2027-01-01', '2026-12-27T10:00Z', '2027-01-04T10:00Z'),
  dated('halloween', '2027-10-31', '2027-10-17T10:00Z', '2027-11-01T10:00Z'),
  dated('hanukkah', '2027-11-25', '2027-11-20T10:00Z', '2027-11-27T10:00Z'),
  dated('christmas', '2027-12-25', '2027-12-12T10:00Z', '2027-12-30T10:00Z'),
  dated('new-year', '2028-01-01', '2027-12-27T10:00Z', '2028-01-04T10:00Z'),
])
const on = (time: string) => onAt(events, at(time)).map(({ id, day }) => `${id} ${day}`)

describe('a holiday', () => {
  it('is on from its first moment until its last', () => {
    expect(['2027-10-17T09:59Z', '2027-10-17T10:00Z', '2027-11-01T09:59Z', '2027-11-01T10:00Z'].map(on)).toEqual([[], ['halloween 2027-10-31'], ['halloween 2027-10-31'], []])
  })
  it('shares its time with another one, the one that started last first', () => {
    expect(on('2027-12-27T09:59Z')).toEqual(['christmas 2027-12-25'])
    expect(on('2027-12-27T12:00Z')).toEqual(['new-year 2028-01-01', 'christmas 2027-12-25'])
    expect(on('2027-12-29T12:00Z')).toEqual(['new-year 2028-01-01', 'christmas 2027-12-25'])
  })
  it('can be on early beside another one, and only the next time it comes', () => {
    const time = at('2027-10-31T12:00Z')
    const later = events.filter(({ ends }) => ends > time)
    expect(onAt(early(later, 'new-year', time), time).map(({ day }) => day)).toEqual(['2028-01-01', '2027-10-31'])
    expect(onAt(early(later, '', time), time).map(({ day }) => day)).toEqual(['2027-10-31'])
  })
  it('has another one that is the closest', () => {
    expect(closest(events)?.map(({ day }) => day)).toEqual(['2027-12-25', '2028-01-01'])
    expect(closest(events.filter(({ id }) => id === 'new-year'))).toBeUndefined()
  })
  it('that the game doesn’t take part in is left out', () => {
    expect(on('2027-11-25T12:00Z')).toEqual([])
  })
  it('says how long it is until then', () => {
    expect([0.2, 1, 23.5, 24, 24.1, 72].map((hours) => daysTo(hours * 3_600_000, 0))).toEqual(['1 hour', '1 hour', '24 hours', '24 hours', '2 days', '3 days'])
  })
  it('names the last day that is whole where the player is', () => {
    const [event] = eventsOf([{ id: 'halloween', day: '2027-10-31', starts: new Date(2027, 9, 17, 6).getTime(), ends: new Date(2027, 10, 1, 6).getTime() }])
    expect(lastDay(event)).toBe('October 31')
    expect(lastDay({ ...event, ends: new Date(2027, 10, 1).getTime() })).toBe('October 31')
  })
})

describe('the rules of a holiday', () => {
  it.each(HOLIDAYS)('are written like those of any custom game, for $season', ({ id, custom }) => {
    expect(customOf(custom)).toBe(custom)
    expect(holidayOf(custom)?.id).toBe(id)
  })
  it('are no weekly challenge’s', () => {
    expect(CHALLENGES.filter(({ custom }) => holidayOf(custom))).toEqual([])
  })
})

describe('a holiday’s match', () => {
  let db: ReturnType<typeof database>
  const host = (token: number, custom: string) => db.mutation(api.games.host, { token: `11111111-1111-4111-8111-11111111111${token}`, name: 'Red Otter', rules: 1, custom, mode: 'holiday' })
  beforeEach(() => { db = database() })

  it('brings together two players of the same holiday', async () => {
    const [snow, moon] = [HOLIDAYS.find(({ id }) => id === 'christmas')!, HOLIDAYS.find(({ id }) => id === 'halloween')!]
    const first = (await host(1, snow.custom)) as Room
    expect(first).toMatchObject({ custom: snow.custom, mode: 'holiday' })
    const other = (await host(2, moon.custom)) as Room
    expect(other.id).not.toBe(first.id)
    expect(await host(3, snow.custom)).toMatchObject({ id: first.id, foe: { name: 'Red Otter' } })
  })
  it('is refused by any other rules', async () => {
    for (const rules of ['walls:off', '', `${HOLIDAYS[0].custom}, spin:wild`]) expect(await host(1, rules)).toEqual({ status: 'past' })
  })
})

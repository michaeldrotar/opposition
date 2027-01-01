import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../convex/_generated/api'
import { customOf } from '../src/core/custom'
import { closest, early, eventsOf, HOLIDAYS, holidayOf, onAt, type Dated } from '../src/core/holidays'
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

describe('the schedule', () => {
  const MINUTE = 60_000
  /** What the browser keeps, whether it is online, and what stands in for the studio’s script. */
  let kept: Map<string, string>
  const page = Object.assign(new EventTarget(), { onLine: true })
  const studio = { answers: true, holidays: async () => (studio.answers ? [dated('halloween', '2027-10-31', '2027-10-17T00:00Z', '2027-11-01T00:00Z')] : []) }
  /** Open a page, and say what it shows, each time that it is told to. */
  async function visit({ online = true, slow = 0 } = {}) {
    page.onLine = online
    studio.answers = online
    vi.resetModules()
    vi.doMock('../src/net/studio', () => ({ mayDevelop: async () => true, fromStudio: async () => { await new Promise((done) => setTimeout(done, slow)); return studio } }))
    const it = await import('../src/net/holidays')
    const shown: [names: string[], sure: boolean][] = []
    const names = () => it.holidaysOn().map(({ id }) => id)
    void it.followHolidays((sure) => shown.push([names(), sure]))
    await vi.advanceTimersByTimeAsync(0)
    return { shown, names, catchUp: it.catchUp, waits: it.holidaysPending }
  }
  beforeEach(() => {
    vi.useFakeTimers({ now: at('2027-10-20T12:00Z'), toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    kept = new Map()
    vi.stubGlobal('navigator', page)
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
    vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, text: string) => void kept.set(key, text) })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock('../src/net/studio') })

  it('brings a holiday once it has answered, and waits for it only if there may be one', async () => {
    const first = await visit({ slow: 300 })
    expect([first.waits(), first.names()]).toEqual([true, []])
    await vi.advanceTimersByTimeAsync(300)
    expect([first.waits(), first.shown]).toEqual([false, [[['halloween'], true]]])
    vi.setSystemTime(at('2027-11-05T12:00Z'))
    expect((await visit({ slow: 300 })).waits()).toBe(false)
  })
  it('brings none without a connection, whatever the browser has heard before', async () => {
    await visit()
    const offline = await visit({ online: false })
    expect([offline.waits(), offline.names()]).toEqual([false, []])
  })
  it('keeps the holiday when the connection is lost later', async () => {
    const page = await visit()
    studio.answers = false
    await vi.advanceTimersByTimeAsync(90 * MINUTE)
    expect(page.names()).toEqual(['halloween'])
  })
  it('is asked again once there is a connection, and nothing jumps until the next screen', async () => {
    const offline = await visit({ online: false })
    studio.answers = true
    page.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(offline.names()).toEqual([])
    offline.catchUp()
    expect(offline.names()).toEqual(['halloween'])
  })
  it('that takes too long is for the next screen', async () => {
    const page = await visit({ slow: 4000 })
    await vi.advanceTimersByTimeAsync(4000)
    expect([page.waits(), page.names()]).toEqual([false, []])
    page.catchUp()
    expect(page.names()).toEqual(['halloween'])
  })
})

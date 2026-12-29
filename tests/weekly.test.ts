import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { customOf } from '../src/core/custom'
import { CHALLENGES, draw, HOLIDAYS, holidayIn, partsOf, playable, record, WEEK, weekAt, type Week } from '../src/core/weekly'
import { shapesOf } from '../src/site/shapes'

const at = (time: string) => weekAt(Date.parse(time))
const HOUR = 3_600_000

describe('a week', () => {
  it('begins on Monday at 10:00 UTC', () => {
    expect(at('2027-01-04T10:00:00Z')).toBe(Date.parse('2027-01-04T10:00:00Z'))
    expect(at('2027-01-04T09:59:59Z')).toBe(Date.parse('2026-12-28T10:00:00Z'))
    expect(at('2027-01-11T09:59:59Z')).toBe(at('2027-01-04T10:00:00Z'))
  })

  const places = ['UTC', 'America/New_York', 'America/Los_Angeles'].map((timeZone) => ({ timeZone, clock: new Intl.DateTimeFormat('en-US', { timeZone, month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }) }))
  it.each(Array.from({ length: 14 }, (_, i) => 2026 + i))('has the whole day of its holiday in America, in %i', (year) => {
    for (const { name, date } of HOLIDAYS)
      for (const { timeZone, clock } of places)
        for (let hour = 0, noon = Date.UTC(year, Math.floor(date / 100) - 1, date % 100, 12); hour < 48; hour++) {
          const time = noon + (hour - 24) * HOUR
          const { month, day, weekday, hour: h } = Object.fromEntries(clock.formatToParts(time).map(({ type, value }) => [type, value]))
          if (Number(month) * 100 + Number(day) !== date) continue
          // Everybody’s week begins at once, which is early on Monday there.
          const early = weekday === 'Mon' && Number(h) < (timeZone === 'UTC' ? 10 : 6)
          if (!early) expect(holidayIn(weekAt(time))?.name, `${name}, ${new Date(time).toISOString()}`).toBe(name)
        }
  })
  it('of a holiday comes once a year, and Christmas right before New Year', () => {
    const names = Array.from({ length: 53 * 10 }, (_, i) => holidayIn(at('2027-01-04T10:00:00Z') + i * WEEK)?.name)
    const found = names.filter(Boolean)
    expect(found).toEqual(found.map((_, i) => ['Perseids', 'Eclipse', 'First snow', 'Midnight'][i % 4]))
    expect(found.length).toBeGreaterThanOrEqual(40)
    names.forEach((name, i) => { if (name === 'Midnight') expect(names[i - 1]).toBe('First snow') })
  })
})

describe('the challenge of a week', () => {
  const now = at('2027-03-01T10:00:00Z')
  const past = (...names: string[]): Week[] => names.map((name, i) => record(now - (i + 1) * WEEK, CHALLENGES.find((one) => one.name === name)!))
  const all = (last: Week[]) => Array.from({ length: 200 }, (_, i) => draw(now, last, () => i / 200).name)

  it('can be any of them at first', () => {
    expect(new Set(all([])).size).toBe(CHALLENGES.length)
  })
  it('hasn’t been there for 12 weeks', () => {
    const names = CHALLENGES.slice(0, 13).map(({ name }) => name)
    const drawn = new Set(all(past(...names)))
    for (const name of names.slice(0, 12)) expect(drawn).not.toContain(name)
    expect(drawn).toContain(names[12])
  })
  it('has no anomaly in common with the week before, but may with the one before that', () => {
    const drawn = new Set(all(past('Nebula', 'Deep space')))
    expect(drawn).not.toContain('Dark matter')
    expect(drawn).toContain('Free fall')
  })
  it('is still found when few are left', () => {
    const rest = CHALLENGES.map(({ name }) => name).filter((name) => name !== 'Dark matter' && name !== 'Nebula')
    const last = ['Nebula', ...rest].map((name) => record(now - WEEK, CHALLENGES.find((one) => one.name === name)!))
    expect(new Set(all(last))).toEqual(new Set(['Dark matter']))
    expect(new Set(all(CHALLENGES.map((one) => record(now - WEEK, one)))).size).toBe(CHALLENGES.length)
  })
})

describe('the rules', () => {
  it.each([...CHALLENGES, ...HOLIDAYS])('of $name are written like those of any custom game, and all of them can be read', (rule) => {
    expect(customOf(rule.custom)).toBe(rule.custom)
    const { anomalies, also } = partsOf(rule)
    const event = rule.custom.includes('event:') ? 1 : 0
    expect(anomalies.length + also.length + event).toBe(rule.custom.split(', ').length)
  })
  it('are all different', () => {
    for (const key of ['name', 'about', 'custom'] as const) expect(new Set([...CHALLENGES, ...HOLIDAYS].map((rule) => rule[key])).size).toBe(CHALLENGES.length + HOLIDAYS.length)
  })
  it('of a past week can’t be played once a part of them is gone', () => {
    expect(['stars:twin', 'stars:twin, moons:three', 'gravity:none'].map((custom) => playable({ name: '', about: '', custom }))).toEqual([true, false, false])
  })
})

describe('what a browser knows', () => {
  const now = at('2027-11-01T04:00:00Z')
  const eclipse = record(now, HOLIDAYS.find(({ name }) => name === 'Eclipse')!)
  const others = CHALLENGES.slice(0, 15).map((rule, i) => record(now - (i + 1) * WEEK, rule))
  const load = async () => {
    vi.resetModules()
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify([eclipse, ...others]) })
    return { ...(await import('../src/net/weeks')), ...(await import('../src/play/weekly')) }
  }
  beforeEach(() => void vi.useFakeTimers({ now: now + HOUR }))
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('is this week and 13 past ones, and what its holiday earns', async () => {
    const { thisWeek, pastWeeks, isPast, earns, datesOf } = await load()
    expect(thisWeek()).toEqual(eclipse)
    expect(pastWeeks()).toEqual(others.slice(0, 13))
    expect([eclipse, others[0], others[13]].map(({ custom }) => isPast(custom))).toEqual([false, true, false])
    expect([eclipse, others[0]].map(({ custom }) => earns(custom))).toEqual(['corona', undefined])
    expect([eclipse, others[0], others[3]].map(datesOf)).toEqual(['Oct 25 – 31', 'Oct 18 – 24', 'Sep 27 – Oct 3'])
  })
  it('makes a past week of this one when it ends, which earns nothing', async () => {
    vi.setSystemTime(now + WEEK)
    const { thisWeek, pastWeeks, isPast, earns } = await load()
    expect(thisWeek()).toBeUndefined()
    expect(pastWeeks()).toEqual([eclipse, ...others.slice(0, 12)])
    expect(isPast(eclipse.custom)).toBe(true)
    expect(earns(eclipse.custom)).toBeUndefined()
  })
})

it('no tile leaves a hole in two rows, in the order of the weeks', () => {
  const drawn = (weeks: string) => shapesOf([...weeks].map((week) => week === 'O')).map((shape) => shape[0] ?? '.').join('')
  expect(['O', 'Oo', 'Ooo', 'Oooo', 'OOOooo', 'OoOooOoooO'].map(drawn)).toEqual(['l', 'lt', 'l..', 'l..t', 'lll..t', 'ltl..l..tl'])
})

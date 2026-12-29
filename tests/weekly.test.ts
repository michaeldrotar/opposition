import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { customOf } from '../src/core/custom'
import { CHALLENGES, draw, missing, partsOf, playable, WEEK, weekAt, type Week } from '../src/core/weekly'

const at = (time: string) => weekAt(Date.parse(time))
const named = (name: string) => CHALLENGES.find((one) => one.name === name)!

it('a week begins on Sunday at 0:00 UTC, all year', () => {
  expect(at('2027-01-03T00:00:00Z')).toBe(Date.parse('2027-01-03T00:00:00Z'))
  expect(at('2027-01-02T23:59:59Z')).toBe(Date.parse('2026-12-27T00:00:00Z'))
  expect(at('2027-07-10T23:59:59Z')).toBe(Date.parse('2027-07-04T00:00:00Z'))
})

describe('the challenge of a week', () => {
  const now = at('2027-03-01T10:00:00Z')
  const past = (...names: string[]): Week[] => names.map((name, i) => ({ began: now - (i + 1) * WEEK, ...named(name) }))
  const all = (weeks: Week[], began = now) => new Set(Array.from({ length: 200 }, (_, i) => draw(began, weeks, () => i / 200).name))

  it('can be any of them at first', () => {
    expect(all([]).size).toBe(CHALLENGES.length)
  })
  it('isn’t there in the 12 weeks before or after', () => {
    const names = CHALLENGES.slice(0, 13).map(({ name }) => name)
    const drawn = all(past(...names))
    for (const name of names.slice(0, 12)) expect(drawn).not.toContain(name)
    expect(drawn).toContain(names[12])
    expect(all(past('Nebula'), now - 13 * WEEK)).not.toContain('Nebula')
  })
  it('has no anomaly in common with the weeks right before and after, but may with others', () => {
    const drawn = all(past('Nebula', 'Deep space'))
    expect(drawn).not.toContain('Dark matter')
    expect(drawn).toContain('Free fall')
    expect(all(past('Nebula'), now - 2 * WEEK)).not.toContain('Dark matter')
  })
  it('is still found when few are left', () => {
    const rest = CHALLENGES.filter(({ name }) => name !== 'Dark matter')
    expect(all(rest.map((one) => ({ began: now - WEEK, ...one })))).toEqual(new Set(['Dark matter']))
    expect(all(CHALLENGES.map((one) => ({ began: now - WEEK, ...one }))).size).toBe(CHALLENGES.length)
  })
  it('is found for each of the 14 weeks that has none, the oldest first', () => {
    const began = (weeks: Week[]) => weeks.map((week) => (now - week.began) / WEEK)
    const weeks = missing(now, [])
    expect(began(weeks)).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0])
    expect(new Set(weeks.slice(1).map(({ name }) => name)).size).toBe(13)
    expect(began(missing(now, weeks.filter((_, i) => i !== 3 && i !== 9)))).toEqual([10, 4])
    expect(missing(now, weeks)).toEqual([])
  })
})

describe('the rules', () => {
  it.each(CHALLENGES)('of $name are written like those of any custom game, and all of them can be read', (rule) => {
    expect(customOf(rule.custom)).toBe(rule.custom)
    const { anomalies, also } = partsOf(rule)
    expect(anomalies.length + also.length).toBe(rule.custom.split(', ').length)
  })
  it('are all different', () => {
    for (const key of ['name', 'about', 'custom'] as const) expect(new Set(CHALLENGES.map((rule) => rule[key])).size).toBe(CHALLENGES.length)
  })
  it('of a week go without what the game no longer has, down to the standard game', () => {
    const rules = ['stars:twin', 'moons:three, stars:twin', 'gravity:none']
    expect(rules.map((custom) => playable({ ...named('Nebula'), custom }))).toEqual(['stars:twin', 'stars:twin', ''].map((custom) => ({ ...named('Nebula'), custom })))
  })
})

describe('what a browser knows', () => {
  const now = at('2027-10-31T04:00:00Z')
  const weeks = CHALLENGES.slice(0, 16).map((rule, i): Week => ({ began: now - i * WEEK, ...rule }))
  const load = async (kept = weeks) => {
    vi.resetModules()
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(kept) })
    return import('../src/net/weeks')
  }
  beforeEach(() => void vi.useFakeTimers({ now: now + 3_600_000 }))
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('is this week and 13 past ones', async () => {
    const { thisWeek, pastWeeks, isPast, weekOf, datesOf } = await load()
    expect(thisWeek()).toEqual(weeks[0])
    expect(pastWeeks()).toEqual(weeks.slice(1, 14))
    expect([0, 1, 14].map((ago) => isPast(weeks[ago].began))).toEqual([false, true, false])
    expect([0, 1, 14].map((ago) => weekOf(weeks[ago].began)?.name)).toEqual([weeks[0].name, weeks[1].name, undefined])
    expect([0, 1, 4].map((ago) => datesOf(weeks[ago]))).toEqual(['Oct 31 – Nov 6', 'Oct 24 – 30', 'Oct 3 – 9'])
  })
  it('makes a past week of this one when it ends', async () => {
    vi.setSystemTime(now + WEEK)
    const { thisWeek, pastWeeks, isPast } = await load()
    expect(thisWeek()).toBeUndefined()
    expect(pastWeeks()).toEqual(weeks.slice(0, 13))
    expect(isPast(now)).toBe(true)
  })
  it('tells two weeks with the same rules apart', async () => {
    const { weekOf, isPast } = await load(weeks.map((week) => ({ ...week, custom: 'gone:on' })))
    expect(weekOf(weeks[3].began)).toEqual({ ...weeks[3], custom: '' })
    expect([0, 3].map((ago) => isPast(weeks[ago].began))).toEqual([false, true])
  })
})

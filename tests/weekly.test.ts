import { describe, expect, it } from 'vitest'
import { customOf } from '../src/core/custom'
import { HOLIDAYS, partsOf, ruleOf, startOf, TURNS, weekOf } from '../src/core/weekly'

const at = (time: string) => weekOf(Date.parse(time))
const nameAt = (time: string) => ruleOf(at(time)).name
const WEEK = at('2027-01-04')

describe('a week', () => {
  it('runs from Monday to Sunday in UTC', () => {
    expect(['2027-01-03T23:59:59Z', '2027-01-04T00:00:00Z', '2027-01-10T23:59:59Z', '2027-01-11T00:00:00Z'].map((t) => at(t) - WEEK)).toEqual([-1, 0, 0, 1])
    expect(startOf(WEEK)).toBe(Date.parse('2027-01-04T00:00:00Z'))
  })
  it('is Midnight first, and then the rules take turns', () => {
    expect(nameAt('2026-12-28')).toBe('Midnight')
    expect(Array.from({ length: TURNS.length + 1 }, (_, i) => ruleOf(WEEK + i).name)).toEqual([...TURNS, TURNS[0]].map((rule) => rule.name))
  })
  it.each([2027, 2028, 2029, 2033])('belongs to a holiday if it has its day, in %i', (year) => {
    expect([`${year}-08-12`, `${year}-10-31`, `${year}-12-25`, `${year + 1}-01-01`].map(nameAt)).toEqual(['Perseids', 'Eclipse', 'First snow', 'Midnight'])
    const year0 = at(`${year}-01-04`)
    const names = Array.from({ length: 52 }, (_, i) => ruleOf(year0 + i).name)
    for (const { name } of HOLIDAYS.slice(0, 3)) expect(names.filter((n) => n === name)).toHaveLength(1)
  })
  it('of a holiday delays a turn and skips none', () => {
    const turns = Array.from({ length: 120 }, (_, i) => ruleOf(WEEK + i)).filter((rule) => !('cosmetic' in rule)).map((rule) => rule.name)
    expect(turns.length).toBeLessThan(120)
    expect(turns).toEqual(turns.map((_, i) => TURNS[i % TURNS.length].name))
  })
})

describe('the rules', () => {
  it.each([...TURNS, ...HOLIDAYS])('of $name are written like those of any custom game, and all of them can be read', (rule) => {
    expect(customOf(rule.custom)).toBe(rule.custom)
    const { anomalies, also } = partsOf(rule)
    const event = rule.custom.includes('event:') ? 1 : 0
    expect(anomalies.length + also.length + event).toBe(rule.custom.split(', ').length)
  })
  it('are all different', () => {
    for (const key of ['name', 'about', 'custom'] as const) expect(new Set([...TURNS, ...HOLIDAYS].map((rule) => rule[key])).size).toBe(TURNS.length + HOLIDAYS.length)
  })
  it('never have the same anomaly two weeks in a row', () => {
    const weeks = Array.from({ length: 300 }, (_, i) => partsOf(ruleOf(WEEK - 1 + i)).anomalies)
    weeks.slice(1).forEach((anomalies, i) => expect(anomalies.filter((anomaly) => weeks[i].includes(anomaly))).toEqual([]))
  })
})

it('a holiday week earns its reward, and no other week does', async () => {
  const { earns } = await import('../src/play/weekly')
  expect(HOLIDAYS.map(({ custom }) => earns(custom))).toEqual(['meteor', 'corona', 'aurora', 'firework'])
  expect([...TURNS.map(({ custom }) => custom), '', 'points:3'].map(earns).filter(Boolean)).toEqual([])
})

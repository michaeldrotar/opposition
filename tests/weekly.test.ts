import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { customOf } from '../src/core/custom'
import { Match } from '../src/core/sim'
import { challengeOf, HOLIDAYS, messageOf, partsOf, pointsOf, ruleOf, scoreOf, startOf, tally, TURNS, weekOf, type Point } from '../src/core/weekly'

const at = (time: string) => weekOf(Date.parse(time))
const nameAt = (time: string) => ruleOf(at(time)).name
const WEEK = at('2027-01-04')
const won = (returns: number): Point => ({ won: true, returns })
const lost = (returns: number): Point => ({ won: false, returns })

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

/** What a player of some level gets to see in a match: every serve, power-up and meteor. */
function dealt(match: Match, level: number, foe: Bot) {
  const me = new Bot(LEVELS[level], 0, level)
  const serves: string[] = []
  const motes = new Set<string>()
  const meteors = new Set<string>()
  const serve = () => serves.push(JSON.stringify([match.balls[0].dx, match.balls[0].dy, match.sky.stars]))
  serve()
  while (match.winner === null) {
    const known = new Set(match.balls.map((b) => b.id))
    match.step(me.think(match), foe.think(match))
    if (match.events.splice(0).some((e) => e.type === 'point') && match.balls.length && match.wait > 0) serve()
    for (const mote of match.motes) motes.add(`${mote.kind} ${mote.y}`)
    for (const b of match.balls) if (b.loose && !known.has(b.id)) meteors.add(`${Math.abs(b.px)} ${b.py}`)
  }
  return [serves, [...motes], [...meteors]]
}

describe('the match against the AI', () => {
  it.each([...TURNS, ...HOLIDAYS].map(({ name }) => name))('deals everybody the same under %s, however they play', (name) => {
    let week = WEEK
    while (ruleOf(week).name !== name) week++
    const [weak, strong] = [1, 6].map((level) => {
      const { tape, bot } = challengeOf(week, 3)
      return dealt(tape.start(), level, bot)
    })
    weak.forEach((all, i) => {
      const n = Math.min(all.length, strong[i].length)
      if (i < 2) expect(n).toBeGreaterThan(1)
      if (!i) return expect(all.slice(0, n)).toEqual(strong[i].slice(0, n))
      // What comes in the tick in which a point ends is gone before anybody sees it.
      const both = all.filter((one) => strong[i].includes(one))
      expect(both).toEqual(strong[i].filter((one) => all.includes(one)))
      expect(both.length).toBeGreaterThanOrEqual(n - 2)
    })
  })
  it('differs from the one of the next turn by the same rule', () => {
    const next = WEEK + TURNS.length
    expect(ruleOf(next).name).toBe(ruleOf(WEEK).name)
    expect(challengeOf(WEEK, 3).tape.start().balls[0].dy).not.toBe(challengeOf(next, 3).tape.start().balls[0].dy)
  })
  it('has the same serves against every rival', () => {
    const [weak, strong] = [0, 6].map((level) => { const { tape, bot } = challengeOf(WEEK, level); return dealt(tape.start(), 3, bot)[0] })
    const n = Math.min(weak.length, strong.length)
    expect(n).toBeGreaterThan(3)
    expect(weak.slice(0, n)).toEqual(strong.slice(0, n))
  })
})

describe('the score', () => {
  it('is highest for winning every point at once, and 0 for never touching the ball', () => {
    expect([scoreOf(Array(7).fill(won(1))), scoreOf(Array(11).fill(won(0))), scoreOf(Array(7).fill(lost(0)))]).toEqual([1000, 1000, 0])
  })
  it('is higher for sooner wins and for defeats that took longer', () => {
    expect(scoreOf([won(2)])).toBeGreaterThan(scoreOf([won(3)]))
    expect(scoreOf([lost(3)])).toBeGreaterThan(scoreOf([lost(2)]))
  })
  it('always counts a point won for more than a point lost', () => {
    expect(scoreOf([won(99)])).toBeGreaterThan(scoreOf([lost(99)]))
  })
  it('comes from the match that was played', () => {
    const { tape, bot } = challengeOf(WEEK, 3)
    const match = tape.start()
    const me = new Bot(LEVELS[3], 0, 1)
    const returns: number[] = []
    let hits = 0
    while (match.winner === null) {
      tape.record(match, me.think(match), bot.think(match))
      for (const e of match.events.splice(0)) {
        if (e.type === 'hit' && !e.who) hits++
        if (e.type === 'point') { returns.push(hits); hits = 0 }
      }
    }
    const points = pointsOf(tape)
    expect(tally(points)).toBe(match.score.join(':'))
    expect(points.map((p) => p.returns)).toEqual(returns)
  })
})

it('a shared result has the rule, the score, the rival, the points and the link', () => {
  expect(messageOf(WEEK, { points: [won(1), lost(2), won(3)], level: 4 }, 'https://example.com/play?weekly')).toBe('Opposition weekly challenge: Binary stars\n687 of 1,000 · 2:1 against Vega (Expert)\n🟦🟧🟦\nhttps://example.com/play?weekly')
})

describe('the best score', () => {
  const box = new Map<string, string>()
  /** The game in a tab that has just been opened. */
  const open = () => {
    vi.resetModules()
    return import('../src/play/weekly')
  }
  beforeEach(() => {
    box.clear()
    vi.stubGlobal('location', { search: '', origin: '' })
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())
  const [good, fair] = [{ points: [won(1)], level: 3 }, { points: [lost(3)], level: 3 }]

  it('is kept, also from another tab, until there is a better one', async () => {
    const [a, b] = [await open(), await open()]
    expect([a.keep(WEEK, fair), b.keep(WEEK, good), a.keep(WEEK, fair), a.keep(WEEK, good)]).toEqual([true, true, false, false])
    expect((await open()).bestOf(WEEK)).toEqual(good)
  })
  it('from before the rival could be chosen was against Procyon', async () => {
    box.set('opposition.weekly', JSON.stringify({ week: WEEK, points: good.points }))
    const a = await open()
    expect(a.bestOf(WEEK)).toEqual(good)
  })
  it('starts over every week, and a match that ends late does not take the new one away', async () => {
    const a = await open()
    a.keep(WEEK, good)
    expect(a.bestOf(WEEK + 1)).toBeUndefined()
    const b = await open()
    b.keep(WEEK + 1, fair)
    a.keep(WEEK, good)
    expect((await open()).bestOf(WEEK + 1)).toEqual(fair)
  })
  it('lasts for as long as the page is open without storage', async () => {
    vi.stubGlobal('localStorage', undefined)
    const a = await open()
    a.keep(WEEK, fair)
    expect(a.bestOf(WEEK)).toEqual(fair)
  })
})

it('a holiday week earns its reward, and no other week does', async () => {
  const { earns } = await import('../src/play/weekly')
  expect(HOLIDAYS.map(({ custom }) => earns(custom))).toEqual(['meteor', 'corona', 'aurora', 'firework'])
  expect([...TURNS.map(({ custom }) => custom), '', 'points:3'].map(earns).filter(Boolean)).toEqual([])
})

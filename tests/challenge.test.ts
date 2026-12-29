import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { challengeOf, levelOf, messageOf, numberOf, pointsOf, scoreOf, tally, type Point } from '../src/core/challenge'
import { dayOf } from '../src/core/day'
import { Match } from '../src/core/sim'

const DAY = dayOf(Date.UTC(2026, 11, 29))
const won = (returns: number): Point => ({ won: true, returns })
const lost = (returns: number): Point => ({ won: false, returns })

/** What a player of some level gets to see in a match: every serve and every power-up. */
function dealt(match: Match, level: number, foe: Bot) {
  const me = new Bot(LEVELS[level], 0, level)
  const serves: string[] = []
  const motes = new Set<string>()
  const serve = () => serves.push(`${match.balls[0].dx} ${match.balls[0].dy}`)
  serve()
  while (match.winner === null) {
    match.step(me.think(match), foe.think(match))
    if (match.events.splice(0).some((e) => e.type === 'point') && match.balls.length && match.wait > 0) serve()
    for (const mote of match.motes) motes.add(`${mote.kind} ${mote.y}`)
  }
  return { serves, motes: [...motes] }
}
const common = (a: string[], b: string[]) => {
  const n = Math.min(a.length, b.length)
  expect(n).toBeGreaterThan(3)
  return [a.slice(0, n), b.slice(0, n)]
}

describe('a day', () => {
  it('changes at midnight UTC', () => {
    const midnight = Date.UTC(2026, 11, 30)
    expect([dayOf(midnight - 1), dayOf(midnight)]).toEqual([DAY, DAY + 1])
  })
  it('has a number and a rival, harder from Monday to Sunday', () => {
    expect([numberOf(DAY), numberOf(DAY + 1)]).toEqual([1, 2])
    const monday = dayOf(Date.UTC(2027, 0, 4))
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => levelOf(monday + i))).toEqual([0, 1, 2, 3, 4, 5, 6, 0])
  })
  it('deals everybody the same serves and power-ups, however they play', () => {
    const [weak, strong] = [1, 6].map((level) => {
      const { tape, bot } = challengeOf(DAY + 2)
      return dealt(tape.start(), level, bot)
    })
    for (const [a, b] of [common(weak.serves, strong.serves), common(weak.motes, strong.motes)]) expect(a).toEqual(b)
    const [c, d] = [1, 6].map((level) => dealt(new Match(3), level, new Bot(LEVELS[3], 1, 1)))
    const [e, f] = common(c.serves, d.serves)
    expect(e).not.toEqual(f)
  })
  it('differs from the next', () => {
    expect(challengeOf(DAY).tape.start().balls[0].dy).not.toBe(challengeOf(DAY + 1).tape.start().balls[0].dy)
  })
})

describe('the score', () => {
  it('is highest for winning every point at once, and 0 for never touching the ball', () => {
    expect([scoreOf(Array(7).fill(won(1))), scoreOf(Array(7).fill(won(0))), scoreOf(Array(7).fill(lost(0)))]).toEqual([1000, 1000, 0])
  })
  it('is higher for sooner wins and for defeats that took longer', () => {
    expect(scoreOf([won(2)])).toBeGreaterThan(scoreOf([won(3)]))
    expect(scoreOf([lost(3)])).toBeGreaterThan(scoreOf([lost(2)]))
  })
  it('always counts a point won for more than a point lost', () => {
    expect(scoreOf([won(99)])).toBeGreaterThan(scoreOf([lost(99)]))
  })
  it('comes from the match that was played', () => {
    const { tape, bot } = challengeOf(DAY)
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

it('a shared result has the number, the score, the points and the link, and nothing about the match', () => {
  const text = messageOf(DAY, [won(1), lost(2), won(3)], 'https://example.com/play?challenge')
  expect(text).toBe('Opposition daily challenge #1\n687 of 1,000 · 2:1\n🟦🟧🟦\nhttps://example.com/play?challenge')
  expect(text).not.toContain(LEVELS[levelOf(DAY)].name)
})

describe('the scored try', () => {
  const box = new Map<string, string>()
  /** The game in a tab that has just been opened. */
  const open = () => {
    vi.resetModules()
    return import('../src/play/challenge')
  }
  beforeEach(() => {
    box.clear()
    vi.stubGlobal('location', { search: '', origin: '' })
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is used up by starting it, also for a page that is opened again', async () => {
    expect((await open()).useTry(DAY)).toBe(true)
    const again = await open()
    expect(again.useTry(DAY)).toBe(false)
    expect(again.triedOn(DAY)).toEqual({ day: DAY })
  })
  it('is used up in the other tabs too', async () => {
    const [a, b] = [await open(), await open()]
    a.useTry(DAY)
    expect(b.useTry(DAY)).toBe(false)
  })
  it('keeps its points, and the next day has a try of its own', async () => {
    const a = await open()
    a.useTry(DAY)
    a.finishTry(DAY, [won(1)])
    const b = await open()
    expect(b.triedOn(DAY)?.points).toEqual([won(1)])
    expect(b.useTry(DAY + 1)).toBe(true)
  })
  it('that ends after midnight does not give the next day’s back', async () => {
    const [a, b] = [await open(), await open()]
    a.useTry(DAY)
    b.useTry(DAY + 1)
    a.finishTry(DAY, [won(1)])
    expect(a.triedOn(DAY)?.points).toEqual([won(1)])
    expect((await open()).useTry(DAY + 1)).toBe(false)
  })
  it('is used up without storage for as long as the page is open', async () => {
    vi.stubGlobal('localStorage', undefined)
    const a = await open()
    expect([a.useTry(DAY), a.useTry(DAY)]).toEqual([true, false])
  })
})

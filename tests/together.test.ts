import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { customOf, describe as told, TOGETHER } from '../src/core/custom'
import { DAILY } from '../src/core/daily'
import { kindOf } from '../src/core/report'
import { Match, shoot, type Input, type MoteKind } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'
import { keep, noBest } from '../src/play/together'

const rest: Input = { to: 0, burst: false }
function empty() {
  const m = new Match(1, { custom: TOGETHER })
  m.wait = 0
  m.balls = []
  return m
}
const run = (m: Match, ticks: number) => { for (let i = 0; i < ticks; i++) m.step(rest, rest) }
/** Two bots of the same level keep a rally going. */
function rally(level: number, seed: number) {
  const m = new Match(seed, { custom: TOGETHER })
  const bots = [new Bot(LEVELS[level], 0, seed + 1), new Bot(LEVELS[level], 1, seed + 2)]
  while (m.winner === null && m.tick < 60 * 600) m.step(bots[0].think(m), bots[1].think(m))
  return m
}
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

it('is one game, whatever else is asked for, and says so', () => {
  expect(customOf(`${TOGETHER}, size:large, points:3, ${[...DAILY, ...Object.values(TWISTS)].map((rule) => rule.custom).join(', ')}`)).toBe(TOGETHER)
  expect(told(TOGETHER)).toEqual(['Together'])
})

describe('a rally', () => {
  it.each([-1, 1] as const)('ends when a ball gets past either player, and keeps its hits', (dir) => {
    const m = empty()
    m.rally = 12
    m.balls = [shoot(dir * 0.9, 0.5, dir, 0, 'set', 0)]
    run(m, 60)
    expect(m.winner).not.toBeNull()
    expect(m.rally).toBe(12)
  })
  it('gets faster with every hit, for longer than in the standard game', () => {
    const pace = (hits: number) => {
      const m = empty()
      m.rally = hits
      m.balls = [shoot(-0.9, 0, -1, 0, 'set', 0)]
      run(m, 10)
      return m.balls[0].quick
    }
    const paces = [0, 20, 60, 120].map(pace)
    expect(paces).toEqual([...paces].sort((a, b) => a - b))
    expect(new Set(paces).size).toBe(4)
  })
  it('starts with long paddles, which shrink to the normal size', () => {
    /** Whether a ball a paddle's length away from the middle comes back. */
    const back = (hits: number) => {
      const m = empty()
      m.rally = hits
      m.balls = [shoot(-0.9, 0.2, -1, 0, 'set', 0)]
      run(m, 20)
      return m.rally > hits
    }
    expect([0, 50, 100].map(back)).toEqual([true, false, false])
    expect(new Match(1, { custom: TOGETHER }).half).toBeGreaterThan(new Match(1).half)
  })
  it('lasts longer the better the two are, and never for ever', () => {
    const [casual, pro] = [1, 6].map((level) => Array.from({ length: 15 }, (_, s) => rally(level, s * 101)))
    expect([...casual, ...pro].every((m) => m.winner !== null)).toBe(true)
    expect(middle(pro.map((m) => m.rally))).toBeGreaterThan(middle(casual.map((m) => m.rally)) * 4)
  })
})

describe('power-ups', () => {
  /** What comes of a ball flying through this one. */
  const take = (kind: MoteKind) => {
    const m = empty()
    for (const p of m.p) Object.assign(p, { stamina: 0.1, charge: 0 })
    m.motes = [{ kind, x: 0, y: 0, age: 1 }]
    m.balls = [shoot(-0.05, 0, 1, 0, 'set', 0)]
    run(m, 5)
    return m.p
  }
  it('are only those that help', () => {
    const m = empty()
    const kinds = new Set<MoteKind>()
    for (let i = 0; i < 60 * 300; i++) {
      m.step(rest, rest)
      for (const { kind } of m.motes) kinds.add(kind)
    }
    expect(kinds).toEqual(new Set(['charge', 'lantern']))
  })
  it('help both players', () => {
    expect(take('charge').map((p) => [p.stamina, p.charge])).toEqual([[1, 1], [1, 1]])
    expect(take('lantern').map((p) => p.lantern)).toEqual([3, 3])
  })
})

it('keeps the best rally with a bot and with a person apart', () => {
  const best = noBest()
  expect([keep(best, 'bot', 9), keep(best, 'bot', 9), keep(best, 'person', 4)]).toEqual([true, false, true])
  expect(best).toEqual({ bot: 9, person: 4 })
})

it('is counted apart from the standard game and from custom ones', () => {
  expect([kindOf(), kindOf(''), kindOf('points:3'), kindOf('walls:off', 'daily'), kindOf(TOGETHER, 'together')]).toEqual([{}, {}, { rules: 'points:3' }, { rules: 'walls:off', mode: 'daily' }, { mode: 'together' }])
})

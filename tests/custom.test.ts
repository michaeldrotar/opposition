import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { customOf, describe as told, moot, readOptions } from '../src/core/custom'
import { LIM, Match, shoot, trace, type Input, type MoteKind } from '../src/core/sim'

const rest: Input = { to: 0, burst: false }
const far: Input = { to: Math.round(LIM * 1000), burst: false }
/** A match by custom rules, with nothing on the court yet. */
function empty(custom: string) {
  const m = new Match(1, { custom })
  m.wait = 0
  m.balls = []
  return m
}
const run = (m: Match, ticks: number, input = rest) => { for (let i = 0; i < ticks; i++) m.step(input, rest) }
/** Let a ball past player `who`. */
function lose(m: Match, who: 0 | 1) {
  m.wait = 0
  m.balls = [shoot(who ? 0.9 : -0.9, 0.5, who ? 1 : -1, 0, 'set', 0)]
  for (let i = 0; i < 60 && m.wait <= 0 && m.winner === null; i++) m.step({ to: -300, burst: false }, { to: -300, burst: false })
}

describe('the text of a custom game', () => {
  it('is the same for the same game, and empty for the standard one', () => {
    expect(customOf('stamina:off, points:3')).toBe(customOf('points:3, stamina:off, ball:normal'))
    expect([customOf(''), customOf('ball:normal'), customOf('ball:warp, toString:x, <b>')]).toEqual(['', '', ''])
  })
  it('leaves out what makes no difference', () => {
    expect(customOf('paddle:free, stamina:off')).toBe('paddle:free')
    expect(customOf('stamina:off, burst:off, charge:off')).toBe('stamina:off, burst:off')
    expect(customOf('spin:off, well:off, veil:off, lantern:off')).toBe('spin:off, well:off, veil:off')
    expect(moot(readOptions('spin:off, well:off, veil:off, guide:off'))).toEqual([])
    expect(moot(readOptions('stamina:off, burst:off, spin:off, quicken:off, split:off, well:off, veil:off'))).toEqual(['charge', 'lantern', 'often', 'net'])
    expect(customOf('light:ball, guide:off')).toBe('light:ball')
    expect(customOf('light:ball, spin:off, well:off, veil:off, lantern:off')).toContain('lantern:off')
  })
  it('has words for players', () => {
    expect(told('points:3, stamina:off')).toEqual(['First to 3', 'No stamina'])
    expect(told()).toEqual([])
  })
})

describe('paddles', () => {
  it('go straight to the hand if they follow it, and never tire', () => {
    const m = empty('paddle:free')
    for (let i = 0; i < 100; i++) {
      m.step(i % 2 ? far : rest, rest)
      expect(m.p[0].y).toBeCloseTo(i % 2 ? LIM : 0, 2)
    }
    expect(m.p[0].stamina).toBe(1)
  })
  it('keep going without stamina', () => {
    const m = empty('stamina:off')
    for (let i = 0; i < 10; i++) run(m, 120, { to: i % 2 ? 400 : -400, burst: false })
    expect(m.p[0]).toMatchObject({ y: 0.4, stamina: 1, tired: false })
  })
  it('reach as far as they are long', () => {
    const reach = (custom: string) => {
      const m = empty(custom)
      m.balls = [shoot(-0.8, 0.14, -1, 0, 'set', 0)]
      run(m, 20)
      return m.rally
    }
    expect([reach('size:small'), reach(''), reach('size:large')]).toEqual([0, 0, 1])
  })
  it('burst never, or more often', () => {
    const bursts = (custom: string) => {
      const m = empty(custom)
      for (let i = 0; i < 60 * 20; i++) m.step({ to: i % 60 < 30 ? 300 : -300, burst: i % 2 === 0 }, rest)
      return m.events.filter((e) => e.type === 'burst').length
    }
    expect(bursts('burst:off')).toBe(0)
    expect(bursts('burst:fast')).toBeGreaterThan(bursts('') * 2)
  })
})

describe('the ball', () => {
  it('takes less time the faster it is', () => {
    const time = (custom: string) => trace(new Match(1, { custom }).balls[0]).t
    const times = ['ball:slow', '', 'ball:fast', 'ball:faster'].map(time)
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(new Set(times).size).toBe(4)
  })
  it('cannot skip past a paddle, however fast', () => {
    for (let x = -0.9; x > -0.96; x -= 0.007) {
      const m = empty('ball:faster')
      m.balls = [{ ...shoot(x, 0, -1, 0, 'comet', 0), quick: 5 }]
      run(m, 3)
      expect(m.rally).toBe(1)
    }
  })
  it('gets faster in a rally by as much as was chosen', () => {
    const quick = (custom: string) => {
      const m = empty(custom)
      m.rally = 9
      m.balls = [shoot(-0.9, 0, -1, 0, 'set', 0)]
      run(m, 10)
      return m.balls[0].quick
    }
    expect(quick('rally:off')).toBe(1)
    expect(quick('rally:fast')).toBeGreaterThan(quick(''))
  })
  it('bends as much as was chosen', () => {
    const bend = (custom: string) => empty(custom).launch(0, 0, 1, 0, 'curl', 1).bend
    expect([bend('spin:off'), bend('spin:wild')]).toEqual([0, bend('') * 2])
  })
  it('is served as often as was chosen, to both sides', () => {
    expect(new Match(1, { custom: 'balls:2' }).balls.map((b) => b.dir).sort()).toEqual([-1, 1])
    expect(new Match(1, { custom: 'balls:3' }).balls).toHaveLength(3)
  })
})

describe('power-ups', () => {
  const seen = (custom: string) => {
    const m = empty(custom)
    const kinds: MoteKind[] = []
    for (let i = 0; i < 60 * 120; i++) {
      const before = m.motes.length
      m.step(rest, rest)
      if (m.motes.length > before) kinds.push(m.motes.at(-1)!.kind)
    }
    return kinds
  }
  it('are only the chosen ones', () => {
    expect(new Set(seen('quicken:off'))).toEqual(new Set(['split', 'charge', 'lantern', 'well', 'veil']))
    expect(new Set(seen('stamina:off, burst:off, well:off'))).toEqual(new Set(['quicken', 'split', 'lantern', 'veil']))
    expect(seen('quicken:off, split:off, charge:off, lantern:off, well:off, veil:off')).toEqual([])
  })
  it('come as often as was chosen', () => {
    expect(seen('often:often').length).toBeGreaterThan(seen('').length)
    expect(seen('').length).toBeGreaterThan(seen('often:rare').length)
  })
})

describe('the end', () => {
  it('comes at the chosen score', () => {
    const m = new Match(1, { custom: 'points:3' })
    for (let i = 0; i < 3; i++) lose(m, 1)
    expect([m.winner, m.score]).toEqual([0, [3, 0]])
  })
  it('comes after the rally in which time runs out, for whoever is ahead', () => {
    const m = new Match(1, { custom: 'time:1' })
    lose(m, 1)
    lose(m, 1)
    expect(m.winner).toBeNull()
    m.tick = 60 * 60
    lose(m, 0)
    expect([m.winner, m.score]).toEqual([0, [2, 1]])
  })
  it('waits for one more point if it is even then', () => {
    const m = new Match(1, { custom: 'time:1' })
    lose(m, 1)
    m.tick = 60 * 60
    lose(m, 0)
    expect(m.winner).toBeNull()
    lose(m, 0)
    expect([m.winner, m.score]).toEqual([1, [1, 2]])
  })
})

it('bots can be beaten when paddles follow the hand', () => {
  const ended = LEVELS.map((level, i) => {
    const m = new Match(i, { custom: 'paddle:free' })
    const bots = [new Bot(level, 0, 1), new Bot(level, 1, 2)]
    while (m.winner === null && m.tick < 60 * 1800) m.step(bots[0].think(m), bots[1].think(m))
    return m.winner !== null
  })
  expect(ended).toEqual(LEVELS.map(() => true))
})

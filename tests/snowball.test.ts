import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { FACE, Match, W, type Ball, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'

const at = (y: number, boost = false): Input => ({ to: Math.round(y * 1000), boost })
const rest = at(0)
/** Deep snow on the whole court, and no ball. */
function deep() {
  const m = new Match(1, { custom: TWISTS.snow.custom })
  m.balls = []
  m.wait = 0
  for (let i = 0; i < 60 * 20; i++) m.step(rest, rest)
  m.motes = []
  return m
}
/** A ball with this much snow on it flies straight from the other player to player 0, at this height. */
const ball = (m: Match, r = 0, y = 0) => m.launch(FACE, y, -1, 0, 'set', 0, 1, r)
const until = (m: Match, done: () => boolean, inputs: [Input, Input] = [rest, rest]) => { while (!done()) m.step(...inputs) }
/** The most snow that a ball has after this many times across the court, and how long the last one took. */
function rolled(m: Match, times: number) {
  let last = { r: 0, t: 0 }
  for (let i = 0; i < times; i++) last = m.trace(ball(m, last.r))
  return last
}

describe('First snow', () => {
  it('sticks to a ball, which gets bigger and slower, up to a limit', () => {
    const m = deep()
    const [once, twice, often, more] = [1, 2, 40, 41].map((times) => rolled(m, times))
    expect(once.r).toBeGreaterThan(0.01)
    expect(twice.r).toBeGreaterThan(once.r)
    expect(twice.t).toBeGreaterThan(once.t)
    expect([more.r, more.t]).toEqual([expect.closeTo(often.r, 4), expect.closeTo(often.t, 1)])
    expect(more.t / once.t).toBeLessThan(1.7)
  })
  it('is gone where a ball has been, until more has fallen', () => {
    const m = deep()
    const fresh = m.trace(ball(m)).r
    m.balls = [ball(m)]
    until(m, () => m.balls[0].x < -0.9)
    m.balls = []
    expect(m.trace(ball(m)).r).toBeLessThan(fresh / 4)
    for (let i = 0; i < 60 * 20; i++) m.step(rest, rest)
    expect(m.trace(ball(m)).r).toBeCloseTo(fresh)
  })
  it('stays on the ball in a usual hit, and a boost knocks it all off', () => {
    const [usual, boosted] = [false, true].map((boost) => {
      const m = deep()
      m.balls = [ball(m, 0.04)]
      until(m, () => m.balls[0].x < -0.85)
      until(m, () => m.balls[0].dir > 0, [at(0.05, boost), rest])
      return { r: m.balls[0].r, t: m.trace(m.balls[0]).t }
    })
    expect(usual.r).toBeGreaterThan(0.04)
    expect(boosted.r).toBe(0)
    expect(boosted.t).toBeLessThan(usual.t)
  })
  it('makes a ball reach further, to a paddle, a wall and a power-up', () => {
    const [small, big] = [0, 0.05].map((r) => {
      const m = deep()
      m.balls = [m.launch(-0.6, m.half(0) + 0.05, -1, 0, 'set', 0, 1, r)]
      m.motes = [{ kind: 'quicken', x: -0.7, y: m.balls[0].y + 0.11, age: 1 }]
      until(m, () => m.balls[0].x < -0.85)
      const took = !m.motes.length
      until(m, () => m.balls[0]?.dir > 0 || m.score[1] > 0)
      const wall = m.launch(-FACE, 0.3, 1, 0.8, 'set', 0, 1, r)
      const path: [number, number][] = []
      m.trace(wall, false, path)
      return { returned: m.score[1] === 0, took, wall: Math.max(...path.map(([, y]) => Math.abs(y))) }
    })
    expect([small.returned, big.returned]).toEqual([false, true])
    expect([small.took, big.took]).toEqual([false, true])
    expect(small.wall - big.wall).toBeGreaterThan(0.03)
    expect(small.wall).toBeLessThan(W)
  })
  it('is known to whoever works out when and where a ball lands, and how big it is then', () => {
    for (const off of [-0.8, 0.2, 0.6]) {
      const m = deep()
      const b: Ball = m.launch(FACE, 0.1, -1, off, 'curl', 1)
      m.balls = [b]
      const { y, t, r } = m.trace(b)
      const from = m.tick
      until(m, () => b.x <= b.r - FACE, [at(b.y > 0 ? -0.48 : 0.48), rest])
      expect([b.y, b.r, (m.tick - from) / 60]).toEqual([y, r, expect.closeTo(t, 6)])
    }
  })
  it('makes the best bot save its boost for a big snowball', () => {
    /** How many of 40 balls with this much snow on them it returns with a boost. */
    const boosts = (r: number) => {
      let n = 0
      for (let seed = 0; seed < 40; seed++) {
        const m = new Match(seed, { custom: TWISTS.snow.custom })
        const bot = new Bot(LEVELS.at(-1)!, 0, seed)
        m.wait = 0
        m.balls = [ball(m, r, 0.1)]
        while (m.balls[0].dir < 0) m.step(bot.think(m), rest)
        if (m.balls[0].kind === 'comet' || m.balls[0].kind === 'stall') n++
      }
      return n
    }
    expect(boosts(0)).toBe(0)
    expect(boosts(0.05)).toBeGreaterThan(15)
  })
})

import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { customOf } from '../src/core/custom'
import { DAILY, ruleOf } from '../src/core/daily'
import { dayOf } from '../src/core/day'
import { FACE, Match, shoot, W, type Ball, type Input } from '../src/core/sim'

const rest: Input = { to: 0, burst: false }
const at = (y: number): Input => ({ to: Math.round(y * 1000), burst: false })
/** A match with only these balls in play. */
function playing(custom: string, ...balls: Ball[]) {
  const m = new Match(1, { custom })
  m.wait = 0
  m.balls = balls
  return m
}
/** Let both players return every ball until there have been `n` hits. */
function rally(m: Match, n: number, each: (m: Match) => void = () => {}) {
  while (m.rally < n) {
    const { y } = m.trace(m.balls[0])
    for (const p of m.p) { p.y = y; p.past.fill(y) }
    m.step(at(y), at(y))
    each(m)
  }
  return m
}

describe('the rule of the day', () => {
  it('changes at midnight UTC and comes back after eight days', () => {
    const noon = Date.UTC(2026, 11, 31, 12)
    const names = Array.from({ length: 8 }, (_, i) => ruleOf(dayOf(noon + i * 86_400_000)).name)
    expect(new Set(names).size).toBe(8)
    expect(ruleOf(dayOf(Date.UTC(2026, 11, 31, 23, 59, 59))).name).toBe(names[0])
    expect(ruleOf(dayOf(Date.UTC(2027, 0, 1))).name).toBe(names[1])
    expect(ruleOf(dayOf(noon + 8 * 86_400_000)).name).toBe(names[0])
  })
  it('is a custom game in its shortest text, which is how it is recognised', () => {
    expect(DAILY.map((rule) => customOf(rule.custom))).toEqual(DAILY.map((rule) => rule.custom))
  })
})

describe('where a ball will land is known', () => {
  for (const { name, custom } of DAILY)
    it(`under ${name}`, () => {
      const m = playing(custom)
      for (const off of [-0.9, -0.2, 0.6]) for (const kind of ['set', 'curl', 'stall'] as const) {
        m.balls = [m.launch(FACE, 0.3, -1, off, kind, kind === 'set' ? 0 : 1, 1, name === 'Snowball' ? 0.08 : 0)]
        const [ball] = m.balls
        const { y } = m.trace(ball)
        // Only spin comes as a surprise.
        if (kind === 'set') expect(m.trace(ball, true).y).toBe(y)
        const away = at(y > 0 ? -0.48 : 0.48)
        while (ball.x > -FACE + ball.r) m.step(away, away)
        expect(ball.y).toBe(y)
      }
    })
})

it('Twin wells are placed alike for both players, and pull', () => {
  const [a, b] = [false, true].map((flip) => new Match(5, { custom: 'stars:twin', flip }).sky.stars)
  expect(b).toEqual(a.map(({ x, y }) => ({ x: -x, y })))
  expect(a[0].x + a[1].x).toBe(0)
  expect(a[0].y + a[1].y).toBe(0)
  const m = playing('stars:twin', shoot(-FACE, 0, 1, 0, 'set', 0))
  const path: [number, number][] = []
  m.trace(m.balls[0], true, path)
  expect(Math.max(...path.map(([, y]) => Math.abs(y)))).toBeGreaterThan(0.03)
})

it('Open sky lets a ball out at the top and in at the bottom', () => {
  const m = playing('walls:off', shoot(0, -W + 0.01, 1, -1, 'set', 0))
  for (let i = 0; i < 5; i++) m.step(rest, rest)
  expect(m.balls[0].y).toBeGreaterThan(W - 0.1)
  expect(m.balls[0].dy).toBeLessThan(0)
  expect(m.events.filter((e) => e.type === 'wall')).toEqual([])
})

describe('Meteor shower', () => {
  const meteor = (y: number): Ball => ({ ...shoot(-0.8, y, -1, 0, 'set', 0), id: 90, loose: true, r: -0.005 })
  const ball = (): Ball => ({ ...shoot(-FACE, 0, 1, 0, 'set', 0), id: 91 })
  it('sends each player the same', () => {
    const m = playing('meteors:on', ball())
    while (m.balls.length < 2) m.step(rest, rest)
    const [a, b] = m.balls.filter((o) => o.loose)
    expect([b.x, b.y, b.dir]).toEqual([-a.x, a.y, -a.dir])
  })
  it('costs nothing to miss', () => {
    const m = playing('meteors:on', ball(), meteor(0.4))
    for (let i = 0; i < 40; i++) m.step(rest, rest)
    expect(m.score).toEqual([0, 0])
    expect(m.balls.map((b) => b.id)).toEqual([91])
  })
  it('makes whatever comes back count', () => {
    const m = playing('meteors:on', ball(), meteor(0))
    for (let i = 0; i < 40; i++) m.step(rest, rest)
    expect(m.balls.map((b) => b.loose)).toEqual([false, false])
    while (m.score[0] < 1) m.step(rest, at(0.48))
    expect(m.score).toEqual([1, 0])
  })
  it('ends the rally with the last ball that counts', () => {
    const m = playing('meteors:on', shoot(-0.9, 0.4, -1, 0, 'set', 0), { ...meteor(0), dir: 1, dx: 1 })
    while (!m.score[1]) m.step(rest, rest)
    expect(m.wait).toBeGreaterThan(0)
    expect(m.balls.map((b) => b.loose)).toEqual([false])
  })
})

it('Heavy legs tire in half the distance and burst twice as often', () => {
  const walked = (custom: string) => {
    const m = playing(custom)
    m.p[0].y = -0.48
    while (!m.p[0].tired) m.step(at(m.p[0].y > 0.4 ? -0.48 : 0.48), rest)
    return m.p[0].y + 0.48
  }
  expect(walked('stamina:half') / walked('')).toBeCloseTo(0.5, 1)
  const ready = (custom: string) => {
    const m = playing(custom)
    m.p[0].charge = 0
    while (m.p[0].charge < 1) m.step(rest, rest)
    return m.tick
  }
  expect(ready('') / ready('burst:double')).toBeCloseTo(2, 1)
})

it('Snowball makes the ball bigger with every hit, so that a paddle reaches further, up to a limit', () => {
  const sizes: number[] = []
  const m = rally(playing('growth:grows', shoot(0, 0, 1, 0, 'set', 0)), 14, ({ balls }) => { if (balls[0].r !== sizes.at(-1)) sizes.push(balls[0].r) })
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
  expect(sizes.length).toBeGreaterThan(8)
  expect(m.balls[0].r).toBeLessThan(0.13)
  const hit = (r: number) => {
    const m = playing('growth:grows', { ...shoot(-0.7, 0.18, -1, 0, 'set', 0), r })
    for (let i = 0; i < 30; i++) m.step(rest, rest)
    return m.rally
  }
  expect([hit(0), hit(0.1)]).toEqual([0, 1])
})

it('Moving net takes the power-ups to both sides, and starts in the middle for every serve', () => {
  const m = playing('net:drifts', shoot(0, 0, 1, 0, 'set', 0))
  const nets: number[] = []
  rally(m, 9, ({ net, motes }) => {
    nets.push(net)
    for (const o of motes) if (o.age < 14) expect(o.x).toBe(net)
  })
  expect(Math.max(...nets)).toBeGreaterThan(0.3)
  expect(Math.min(...nets)).toBeLessThan(-0.3)
  while (m.wait <= 0) m.step(at(0.48), at(-0.48))
  expect(m.net).toBe(0)
})

describe('bots can play', () => {
  for (const { name, custom } of DAILY)
    it(name, () => {
      let wins = 0
      for (let seed = 0; seed < 6; seed++) {
        const m = new Match(seed * 31, { custom })
        const good = seed % 2
        const bots = [new Bot(LEVELS[good ? 1 : 5], 0, seed), new Bot(LEVELS[good ? 5 : 1], 1, seed + 1)]
        while (m.winner === null && m.tick < 60 * 600) m.step(bots[0].think(m), bots[1].think(m))
        if (m.winner === good) wins++
      }
      expect(wins).toBeGreaterThan(3)
    })
})

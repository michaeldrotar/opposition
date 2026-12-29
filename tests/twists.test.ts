import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { customOf } from '../src/core/custom'
import { FACE, Match, shoot, type Ball, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'

const at = (y: number): Input => ({ to: Math.round(y * 1000), burst: false })
const rest = at(0)
const { eclipse, snow, perseids, midnight } = TWISTS
/** A match with only these balls in play. */
function playing(custom: string, ...balls: Ball[]) {
  const m = new Match(1, { custom })
  m.wait = 0
  m.balls = balls
  return m
}
/** Both players get out of the way of every ball. */
function pass(m: Match, until: () => boolean) {
  while (!until()) m.step(...(m.p.map((_, i) => at((m.balls.find((b) => b.dir > 0 === !!i)?.y ?? 0) > 0 ? -0.48 : 0.48)) as [Input, Input]))
}

it('the rules of an event are a custom game in its shortest text, which is how it is recognised', () => {
  for (const { custom } of Object.values(TWISTS)) expect(customOf(custom)).toBe(custom)
})

it.each(Object.values(TWISTS))('$name is the same for both players', ({ custom }) => {
  const [a, b] = [false, true].map((flip) => new Match(5, { custom, flip }))
  const mirrored = (x: number) => Math.round(x * 1e9) / 1e9 || 0
  for (let i = 0; i < 1500; i++) {
    // Each returns every ball in the middle of the paddle.
    for (const m of [a, b]) m.p.forEach((p, side) => { const [ball] = m.balls.filter((o) => !o.loose && o.dir > 0 === !!side); if (ball) p.y = m.trace(ball).y; p.past.fill(p.y) })
    a.step(at(a.p[0].y), at(a.p[1].y))
    b.step(at(b.p[0].y), at(b.p[1].y))
    expect(b.balls.map((o) => [mirrored(-o.x), mirrored(o.y)])).toEqual(a.balls.map((o) => [mirrored(o.x), mirrored(o.y)]))
    if (a.moon) expect([mirrored(-b.moon!.x), b.moon!.y]).toEqual([mirrored(a.moon.x), a.moon.y])
  }
})

describe('Eclipse', () => {
  it('crosses the whole court, starting at the edge for every serve', () => {
    const m = playing(eclipse.custom)
    const ys: number[] = []
    for (let i = 0; i < 60 * 10; i++) { m.step(rest, rest); ys.push(m.moon!.y) }
    expect([ys[0] < -0.55, Math.max(...ys) > 0.6]).toEqual([true, true])
    m.balls = [shoot(0.9, 0.4, 1, 0, 'set', 0)]
    pass(m, () => m.score[0] > 0)
    expect(m.moon!.y).toBeLessThan(-0.55)
  })
  it('hides what is behind the moon and nothing else', () => {
    const m = playing(eclipse.custom)
    for (let i = 0; i < 60 * 4; i++) m.step(rest, rest)
    const { x, y } = m.moon!
    expect([m.hides({ x, y }), m.hides({ x: x + 0.2, y }), m.hides({ x: x + 0.22, y }), m.hides({ x: -FACE, y: 0 })]).toEqual([true, true, false, false])
    expect(new Match(1).hides({ x: 0, y: 0 })).toBe(false)
  })
  it('keeps bots from knowing of a ball that they have never seen, unless they have a Lantern', () => {
    const answer = (lantern: number) => {
      const m = playing(eclipse.custom)
      for (let i = 0; i < 60 * 4; i++) m.step(rest, rest)
      m.balls = [shoot(m.moon!.x, m.moon!.y, 1, 0.7, 'set', 0)]
      m.p[1].lantern = lantern
      const bot = new Bot({ ...LEVELS[6], react: 0 }, 1, 1)
      return bot.think(m).to
    }
    expect(answer(0)).toBe(0)
    expect(answer(1)).not.toBe(0)
  })
})

describe('First snow', () => {
  const across = (m: Match) => {
    m.wait = 0
    m.balls = [m.launch(-FACE, 0.3, 1, 0, 'set', 0)]
    return m.trace(m.balls[0])
  }
  it('slows a ball, except in the track of another', () => {
    const m = playing(snow.custom)
    for (let i = 0; i < 60 * 20; i++) m.step(rest, rest)
    const deep = across(m).t
    pass(m, () => m.balls[0]?.x > 0.95)
    const track = across(m).t
    expect(deep / track).toBeGreaterThan(1.4)
    m.balls = []
    for (let i = 0; i < 60 * 20; i++) m.step(rest, rest)
    expect(across(m).t).toBeCloseTo(deep, 1)
  })
  it('is known to whoever works out when and where a ball lands', () => {
    const m = playing(snow.custom)
    for (const off of [-0.8, 0.2, 0.6]) {
      m.wait = 0
      m.balls = [m.launch(FACE, 0.1, -1, off, 'curl', 1)]
      const [ball] = m.balls
      const { y, t } = m.trace(ball)
      const from = m.tick
      pass(m, () => ball.x <= -FACE)
      expect([ball.y, (m.tick - from) / 60]).toEqual([y, expect.closeTo(t, 6)])
    }
  })
})

describe('Perseids', () => {
  it('cross the whole court towards both players, and cost nothing to miss', () => {
    const m = playing(perseids.custom, { ...shoot(-FACE, 0, 1, 0, 'cut', 0), id: 91 })
    const back = { ...m.balls[0] }
    while (m.balls.length < 2) {
      if (m.balls[0].x > 0.5) m.balls[0] = { ...back }
      m.step(rest, rest)
    }
    const meteors = m.balls.filter((b) => b.loose)
    expect(meteors.map((b) => Math.sign(b.x))).toEqual(meteors.map((b) => -b.dir))
    expect(meteors.map((b) => b.dir).sort()).toEqual([-1, 1])
    for (const b of meteors) expect(Math.abs(b.x)).toBeGreaterThan(0.7)
    m.balls = meteors
    m.events = []
    pass(m, () => !m.balls.length)
    expect(m.score).toEqual([0, 0])
    expect(m.events.filter((e) => e.type === 'wall')).toEqual([])
  })
  it('count once somebody has hit them', () => {
    const m = playing(perseids.custom, { ...shoot(-0.8, 0, -1, 0, 'set', 0), id: 90, loose: true, r: -0.004 })
    while (m.balls[0].loose) m.step(rest, rest)
    pass(m, () => m.score[0] > 0)
    expect(m.score).toEqual([1, 0])
  })
})

it('Midnight keeps bots from knowing where the other paddle is before the first firework', () => {
  const answer = (rally: number, y: number) => {
    const m = playing(midnight.custom, shoot(0.5, 0.1, 1, 0, 'set', 0))
    m.rally = rally
    m.p[0].y = y
    return new Bot({ ...LEVELS[6], react: 0, spin: 0, attack: 0 }, 1, 1).think(m).to
  }
  expect(answer(0, 0.4)).toBe(answer(0, -0.4))
  expect(answer(1, 0.4)).not.toBe(answer(1, -0.4))
})

describe('bots can play', () => {
  it.each(Object.values(TWISTS))('$name, and the better one wins', ({ custom }) => {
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

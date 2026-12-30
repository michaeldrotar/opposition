import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { customOf } from '../src/core/custom'
import { FACE, Match, shoot, type Ball, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'

const at = (y: number): Input => ({ to: Math.round(y * 1000), boost: false })
const rest = at(0)
const { eclipse, snow, perseids } = TWISTS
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
    expect(b.moon).toEqual(a.moon)
  }
})

describe('Eclipse', () => {
  const places = { middle: { x: 0, y: 0 }, top: { x: 0, y: -0.33 }, bottom: { x: 0, y: 0.33 }, left: { x: -0.33, y: 0 }, right: { x: 0.33, y: 0 } }
  const covered = (m: Match) => Object.values(places).filter((at) => m.hides(at)).length
  /** A rally behind the moon, with this ball. */
  const behind = (ball = shoot(0, 0, 1, 0, 'set', 0)) => {
    const m = playing(eclipse.custom, ball)
    m.rally = 1
    return m
  }

  it('covers the middle for ten seconds, and slides off and back in seven', () => {
    const m = playing(eclipse.custom)
    const all: boolean[] = []
    for (let i = 0; i < 60 * 34; i++) { all.push(covered(m) === 5); m.step(rest, rest) }
    const from = (at: number, secs: number) => all.slice(at * 60, (at + secs) * 60)
    for (const round of [0, 17]) {
      expect(from(round + 0.1, 9.8).every(Boolean)).toBe(true)
      expect(from(round + 11, 5).some(Boolean)).toBe(false)
    }
  })
  it('is all gone for about a second', () => {
    const m = playing(eclipse.custom)
    let clear = 0
    for (let i = 0; i < 60 * 17; i++) { m.step(rest, rest); if (!covered(m)) clear++ }
    expect(clear / 60).toBeGreaterThanOrEqual(1)
    expect(clear / 60).toBeLessThan(2.5)
  })
  it('goes on through points, serves and the wait before them', () => {
    const [quiet, busy] = [playing(eclipse.custom), new Match(9, { custom: eclipse.custom, wait: 3 })]
    for (let i = 0; i < 60 * 20; i++) {
      quiet.step(rest, rest)
      busy.step(at(0.48), at(0.48))
      expect(busy.moon).toEqual(quiet.moon)
    }
    expect(busy.score[0] + busy.score[1]).toBeGreaterThan(2)
  })
  it('never hides what is outside the middle', () => {
    const m = playing(eclipse.custom)
    for (let i = 0; i < 60 * 17; i++) {
      m.step(rest, rest)
      expect([m.hides({ x: 0.35, y: 0 }), m.hides({ x: 0, y: 0.35 }), m.hides({ x: -0.25, y: -0.25 })]).toEqual([false, false, false])
    }
  })
  it('shows a ball behind the moon to nobody but the player with a Lantern, and to them only faintly', () => {
    const m = behind()
    m.p[1].lantern = 1
    const seen = m.shown(m.balls[0], 1)
    expect([m.shown(m.balls[0], 0), m.shown(m.balls[0])]).toEqual([0, 0])
    expect([seen > 0, seen < 1]).toEqual([true, true])
  })
  it('shows a serve until it has flown off, and then no more', () => {
    const m = new Match(1, { custom: eclipse.custom })
    const [ball] = m.balls
    expect(m.shown(ball, 0)).toBe(1)
    while (Math.abs(m.balls[0].x) < 0.2) m.step(rest, rest)
    expect([m.shown(m.balls[0], 0), m.shown(m.balls[0], 1)]).toEqual([0, 0])
  })
  it('keeps bots from knowing of a ball until it is out, unless they have a Lantern', () => {
    const went = (lantern: number) => {
      const m = behind(shoot(0, 0, 1, 0.7, 'set', 0))
      m.p[1].lantern = lantern
      const bot = new Bot({ ...LEVELS[6], react: 0 }, 1, 1)
      const all: { hidden: boolean; to: number }[] = []
      while (m.balls[0].x < 0.5) { all.push({ hidden: m.hides(m.balls[0]), to: bot.think(m).to }); m.step(rest, rest) }
      return { behind: all.filter((w) => w.hidden).some((w) => w.to), out: all.at(-1)!.to !== 0 }
    }
    expect([went(0), went(1)]).toEqual([{ behind: false, out: true }, { behind: true, out: true }])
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

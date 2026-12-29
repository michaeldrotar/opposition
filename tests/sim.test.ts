import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import type { MoteKind } from '../src/core/powerups'
import { FACE, LIM, Match, ONLINE, randoms, RULES, shoot, Tape, trace, WALK, type Input, type MatchEvent } from '../src/core/sim'

const rest: Input = { to: 0, boost: false }
/** A match with one ball about to reach player 0 at `y`, drifting down. */
function incoming(y = 0) {
  const m = new Match(1)
  m.wait = 0
  m.balls = [shoot(0, y - 0.24, -1, 0.3, 'set', 0)]
  const land = trace(m.balls[0])
  m.p[0].y = land.y
  m.p[0].past.fill(land.y)
  return { m, land }
}
/** Play until player 0 hits or the point ends, steering with `to(seconds before the ball lands)`. */
function hit(m: Match, input: (left: number) => Input) {
  const seen: MatchEvent[] = []
  for (let i = 0; i < 300 && !seen.some((e) => e.type === 'hit' || e.type === 'point'); i++) {
    m.step(input(m.balls[0] ? trace(m.balls[0]).t : 0), rest)
    seen.push(...m.events.splice(0))
  }
  return seen.find((e) => e.type === 'hit')
}
const mil = (y: number) => Math.round(y * 1000)

describe('shots', () => {
  it('a still paddle plays a Set', () => {
    const { m, land } = incoming()
    expect(hit(m, () => ({ to: mil(land.y), boost: false }))).toMatchObject({ who: 0, kind: 'set' })
  })
  for (const [name, way, boost] of [['curl', 1, false], ['cut', -1, false], ['comet', 1, true], ['stall', -1, true]] as const)
    it(`moving ${way > 0 ? 'with' : 'against'} the ball${boost ? ' in a boost' : ''} plays a ${name}`, () => {
      const { m, land } = incoming()
      const from = land.y - way * 0.09
      m.p[0].y = from
      const e = hit(m, (left) => (left > (boost ? 0.05 : 0.15) ? { to: mil(from), boost: false } : { to: mil(land.y + way * 0.05), boost }))
      expect(e).toMatchObject({ who: 0, kind: name })
    })
  it('leaves at the same angle for the same contact spot, whatever the shot', () => {
    const [a, b] = [shoot(-FACE, 0, 1, 0.5, 'set', 0), shoot(-FACE, 0, 1, 0.5, 'comet', 1)]
    expect([a.dx, a.dy]).toEqual([b.dx, b.dy])
  })
  it('only spin makes a ball land away from where it looks', () => {
    const off = (b: ReturnType<typeof shoot>) => Math.abs(trace(b).y - trace(b, true).y)
    expect(off(shoot(-FACE, 0, 1, 0.2, 'set', 0))).toBe(0)
    expect(off(shoot(-FACE, 0, 1, -0.4, 'curl', 1))).toBeGreaterThan(0.2)
  })
})

describe('stamina and boost', () => {
  it('a rested paddle tires before it has crossed the court, and a boost crosses it', () => {
    const cross = (boost: boolean) => {
      const m = new Match(1)
      m.p[0].y = -LIM
      m.wait = 0
      m.balls = []
      for (let i = 0; i < (boost ? 30 : (60 * 2.4) / WALK); i++) {
        m.step({ to: mil(LIM), boost: boost && i === 0 }, rest)
        if (m.p[0].tired) break
      }
      return m.p[0]
    }
    expect(cross(false).tired).toBe(true)
    expect(cross(false).y).toBeLessThan(LIM - 0.2)
    expect(cross(true).y).toBeCloseTo(LIM, 2)
  })
})

describe('Split', () => {
  /** Two balls on their way to player 0, who stands where the first will land. */
  const two = () => {
    const m = new Match(1)
    m.wait = 0
    m.balls = [{ ...shoot(-0.5, -0.3, -1, 0, 'set', 0), id: 1 }, { ...shoot(-0.5, 0.4, -1, 0, 'set', 0), id: 2 }]
    m.p[0].y = -0.3
    m.p[0].past.fill(-0.3)
    return m
  }
  const run = (m: Match, y: number) => { for (let i = 0; i < 45; i++) m.step({ to: mil(y), boost: false }, rest) }
  it('missing one ball costs a point and the other stays in play', () => {
    const m = two()
    run(m, -0.3)
    expect(m.score).toEqual([0, 1])
    expect(m.balls).toHaveLength(1)
    expect(m.balls[0].dir).toBe(1)
    expect(m.wait).toBeLessThanOrEqual(0)
  })
  it('missing both costs two, and then a new ball is served', () => {
    const m = two()
    m.p[0].y = 0.05
    m.p[0].past.fill(0.05)
    run(m, 0.05)
    expect(m.score).toEqual([0, 2])
    expect(m.wait).toBeGreaterThan(0)
  })
  it('the last point ends the match with a ball still in play', () => {
    const m = two()
    m.score = [0, 6]
    run(m, -0.3)
    expect(m.winner).toBe(1)
  })
})

describe('power-ups', () => {
  /** Player 0 has just hit a ball that is about to meet a power-up on the centre line. */
  const taking = (kind: MoteKind) => {
    const m = new Match(1)
    m.wait = 0
    m.balls = [shoot(-0.1, 0.1, 1, 0, 'set', 0)]
    m.motes = [{ kind, x: 0, y: 0.1, age: 1 }]
    while (m.motes.some((o) => o.kind === kind && o.age < 14)) m.step(rest, rest)
    return m
  }
  /** Both players return every ball to the same place. Tells what each ball was like as it was hit. */
  const returns = (m: Match, n: number) => {
    const seen: { who: 0 | 1; dark: boolean; lit: boolean }[] = []
    while (seen.length < n) {
      const at = m.balls[0]
      const y = mil(trace(at, false, undefined, m.well).y)
      const lit = m.p[at.dir > 0 ? 1 : 0].lantern > 0
      m.p.forEach((p) => { p.y = y / 1000; p.past.fill(p.y) })
      m.step({ to: y, boost: false }, { to: y, boost: false })
      for (const e of m.events.splice(0)) if (e.type === 'hit') seen.push({ who: e.who, dark: m.balls[0].dark, lit })
    }
    return seen
  }
  it('Veil hides this ball and the next two shots of whoever took it', () => {
    const m = taking('veil')
    expect(m.balls[0].dark).toBe(true)
    expect(returns(m, 7).map((s) => s.dark && s.who)).toEqual([false, 0, false, 0, false, false, false])
  })
  it('Lantern lights the next three balls that come to whoever took it', () => {
    expect(returns(taking('lantern'), 8).map((s) => s.lit && s.who)).toEqual([false, 0, false, 0, false, 0, false, false])
  })
  it('Well pulls balls from both sides towards it, and its true path is known', () => {
    for (const dir of [1, -1] as const) {
      const m = taking('well')
      m.balls = [shoot(-dir * 0.9, -0.2, dir, 0, 'set', 0)]
      const { y } = trace(m.balls[0], false, undefined, m.well)
      expect(y).toBeGreaterThan(trace(m.balls[0], true, undefined, m.well).y + 0.1)
      while (m.balls[0].x * dir < FACE) m.step({ to: 500, boost: false }, { to: 500, boost: false })
      expect(m.balls[0].y).toBeCloseTo(y, 9)
    }
  })
  it('a well that is about to go bends a ball only until then', () => {
    const m = taking('well')
    m.well!.left = 30
    m.balls = [shoot(-0.2, -0.2, 1, 0, 'set', 0)]
    const { y } = trace(m.balls[0], false, undefined, m.well)
    while (m.balls[0].x < FACE) m.step({ to: 500, boost: false }, { to: 500, boost: false })
    expect(m.balls[0].y).toBeCloseTo(y, 9)
    expect(m.well).toBeNull()
  })
  it('a well is gone when the next ball is served', () => {
    const m = taking('well')
    while (m.wait <= 0) m.step(rest, { to: 500, boost: false })
    expect(m.well).toBeNull()
  })
})

describe('a match', () => {
  const play = (a: number, b: number, seed: number) => {
    const tape = new Tape(seed)
    const m = tape.start()
    const bots = [new Bot(LEVELS[a], 0, seed + 1), new Bot(LEVELS[b], 1, seed + 2)]
    while (m.winner === null && m.tick < 60 * 1200) tape.record(m, bots[0].think(m), bots[1].think(m))
    return { m, tape }
  }
  it('ends at seven', () => {
    const { m } = play(3, 3, 5)
    expect(Math.max(...m.score)).toBe(7)
    expect(m.score[m.winner!]).toBe(7)
  })
  it('plays out the same from its recorded inputs', () => {
    const { m, tape } = play(4, 5, 11)
    const again = tape.start()
    for (const [a, b] of tape.inputs) again.step(a, b)
    expect({ score: again.score, p: again.p, best: again.best, tick: again.tick }).toEqual({ score: m.score, p: m.p, best: m.best, tick: m.tick })
  })
  it('a stronger bot wins most games against a weaker one', () => {
    let wins = 0
    for (let s = 0; s < 20; s++) if (play(6, 2, s * 17).m.winner === 0) wins++
    expect(wins).toBeGreaterThan(15)
  })
})

it('plays by the rules of its version', () => {
  const match = new Match(11, ONLINE)
  const rnd = randoms(9)
  const anywhere = () => ({ to: Math.floor(rnd() * 1000) - 500, boost: rnd() < 0.3 })
  for (let a = rest, b = rest; match.winner === null; match.step(a, b)) if (match.tick % 30 === 0) [a, b] = [anywhere(), anywhere()]
  // If this changes, raise RULES.
  expect([RULES, match.tick, ...match.score, match.p[0].y, match.p[1].stamina]).toMatchInlineSnapshot(`
    [
      2,
      2057,
      4,
      7,
      -0.2083333333333332,
      0.18666666666666645,
    ]
  `)
})

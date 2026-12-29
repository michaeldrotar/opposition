import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { customOf } from '../src/core/custom'
import { ANOMALIES, type Anomaly } from '../src/core/anomalies'
import { FACE, Match, shoot, WHIRL, whirlOf, ZONE, zonesOf, type Ball, type Drift, type Input } from '../src/core/sim'

const at = (y: number): Input => ({ to: Math.round(y * 1000), boost: false })
const rest = at(0)
const { runaway, shields, zones, twister, chaos } = ANOMALIES
const FRESH = [runaway, shields, zones, twister, chaos]
/** A match with only these balls in play. */
function playing(custom: string, ...balls: Ball[]) {
  const m = new Match(1, { custom })
  m.wait = 0
  m.balls = balls
  return m
}
/** Nobody returns this ball, and nothing else is in play. */
function lose(m: Match, who: 0 | 1) {
  m.wait = 0
  m.balls = [shoot(who ? 0.95 : -0.95, 0.5, who ? 1 : -1, 0, 'set', 0)]
  for (const p of m.p) p.shield = false
  while (m.balls[0].id === 0 && m.winner === null) m.step(at(-0.4), at(-0.4))
}
const drift = (what: Partial<Drift>): Drift => ({ zones: false, twister: false, way: 1, side: 1, from: 0, now: 0, ...what })

it('each is a custom game in its shortest text, and all of them can be on at once', () => {
  const all = Object.values<Anomaly>(ANOMALIES).map((m) => m.custom)
  expect(all.map(customOf)).toEqual(all)
  expect(customOf(all.join(', ')).split(', ').sort()).toEqual([...all].sort())
})

it.each(FRESH)('$name is the same for both players', ({ custom }) => {
  const [a, b] = [false, true].map((flip) => new Match(5, { custom, flip }))
  const near = (x: number) => Math.round(x * 1e9) / 1e9 || 0
  for (let i = 0; i < 3000; i++) {
    // Each returns every ball in the middle of the paddle, and now and then gets out of the way.
    for (const m of [a, b]) m.p.forEach((p, side) => { const [ball] = m.balls.filter((o) => !o.loose && o.dir > 0 === !!side); if (ball) p.y = m.tick % 500 < 300 ? m.trace(ball).y : ball.y > 0 ? -0.48 : 0.48; p.past.fill(p.y) })
    a.step(at(a.p[0].y), at(a.p[1].y))
    b.step(at(b.p[0].y), at(b.p[1].y))
    if (i % 20) continue
    expect(b.balls.map((o) => [near(-o.x), near(o.y)])).toEqual(a.balls.map((o) => [near(o.x), near(o.y)]))
    expect([b.twist, b.p[0].shield, b.p[1].shield, b.score[1]]).toEqual([a.twist, a.p[1].shield, a.p[0].shield, a.score[0]])
  }
  expect(a.score[0] + a.score[1]).toBeGreaterThan(1)
})

describe('where a ball will land is known', () => {
  it.each([zones, twister, runaway])('with $name', ({ custom }) => {
    const m = playing(custom)
    for (const off of [-0.8, -0.2, 0.1, 0.5]) for (const kind of ['set', 'curl', 'stall'] as const) {
      m.wait = 0
      m.rally = 0
      m.balls = [m.launch(FACE, 0.1, -1, off, kind, kind === 'set' ? 0 : 1, 2)]
      const [ball] = m.balls
      const { y } = m.trace(ball)
      if (kind === 'set') expect(m.trace(ball, true).y).toBe(y)
      m.p[0].y = Math.max(-0.48, Math.min(0.48, y))
      m.events = []
      while (!m.events.some((e) => e.type === 'hit')) m.step(at(m.p[0].y), rest)
      expect(m.events.find((e) => e.type === 'hit')).toMatchObject({ y })
    }
  })
})

it('Runaway makes every hit faster than the one before, and starts again for every point', () => {
  const quick = (custom: string) => {
    const m = playing(custom, shoot(0, 0, 1, 0, 'set', 0))
    const all: number[] = []
    while (m.rally < 12) {
      const before = m.rally
      const { y } = m.trace(m.balls[0])
      for (const p of m.p) { p.y = y; p.past.fill(y); p.quick = 0 }
      m.motes = []
      m.step(at(y), at(y))
      if (m.rally > before) all.push(m.balls[0].quick)
    }
    return { all, m }
  }
  const { all, m } = quick(runaway.custom)
  expect(all).toEqual([...all].sort((a, b) => a - b))
  expect(new Set(all).size).toBe(all.length)
  expect(all.at(-1)! - 1).toBeGreaterThan(3 * (quick('').all.at(-1)! - 1))
  lose(m, 1)
  expect(m.balls[0].quick).toBeLessThan(1)
})

describe('Shields', () => {
  const miss = (m: Match) => {
    const [ball] = m.balls
    while (m.balls.includes(ball)) m.step(at(-0.4), at(-0.4))
  }
  it('stop the first ball that gets past, and send it back without counting a hit', () => {
    const m = playing(shields.custom, shoot(-0.9, 0.4, -1, 0.3, 'set', 0))
    miss(m)
    expect([m.score, m.rally, m.balls.length, m.p.map((p) => p.shield)]).toEqual([[0, 0], 0, 1, [false, true]])
    expect(m.balls[0]).toMatchObject({ dir: 1 })
    expect(m.balls[0].dy).toBeGreaterThan(0)
    m.balls = [shoot(-0.9, 0.4, -1, 0, 'set', 0)]
    miss(m)
    expect(m.score).toEqual([0, 1])
  })
  it('are back for the next point', () => {
    const m = playing(shields.custom)
    lose(m, 0)
    expect(m.p.map((p) => p.shield)).toEqual([true, true])
  })
  it('let meteors through', () => {
    const m = playing(shields.custom, { ...shoot(-0.9, 0.4, -1, 0, 'set', 0), loose: true })
    miss(m)
    expect(m.p[0].shield).toBe(true)
  })
  it('keep a bot from spending its boost on a ball that they stop', () => {
    const boosts = (shield: boolean) => {
      const m = playing(shields.custom, shoot(0.6, 0.45, 1, 0, 'set', 0))
      m.p[1].y = -0.45
      m.p[1].shield = shield
      return new Bot({ ...LEVELS[6], react: 0, spin: 0, attack: 0 }, 1, 1).think(m).boost
    }
    expect([boosts(true), boosts(false)]).toEqual([false, true])
  })
})

describe('Slow zones', () => {
  it('drift over the court, each as far from one player as the other from the other', () => {
    const seen = Array.from({ length: 1800 }, (_, now) => zonesOf(drift({ zones: true, now })))
    expect(seen.every(([a, b]) => a.x === -b.x && a.y === -b.y)).toBe(true)
    const xs = seen.map(([a]) => a.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.6)
    expect(Math.max(...seen.map(([a]) => Math.abs(a.y))) + ZONE).toBeLessThan(0.6)
  })
  it('slow a ball inside them without turning it', () => {
    const fly = (inside: boolean) => {
      const m = playing(zones.custom)
      const [{ x, y }] = zonesOf(m.sky.drift)
      m.balls = [shoot(inside ? x : 0, inside ? y : 0, 1, 0.1, 'set', 0)]
      const [from] = m.balls.map((b) => ({ ...b }))
      m.step(rest, rest)
      return { far: m.balls[0].x - from.x, dy: m.balls[0].dy }
    }
    expect(fly(true).far / fly(false).far).toBeLessThan(0.5)
    expect(fly(true).dy).toBe(fly(false).dy)
  })
})

describe('Twister', () => {
  it('throws a ball the way it turns, and only one that touches it', () => {
    const { x, y } = whirlOf(drift({ twister: true }))!
    const thrown = (side: 1 | -1, dir: 1 | -1, off = 0) => {
      const m = playing(twister.custom, shoot(x - 0.2 * dir, side * y + off, dir, 0, 'set', 0))
      m.sky = { ...m.sky, drift: drift({ twister: true, side }) }
      for (let i = 0; i < 25; i++) m.step(rest, rest)
      return [whirlOf(m.sky.drift)!.turn, m.balls[0].dy]
    }
    for (const side of [1, -1] as const) for (const dir of [1, -1] as const) {
      const [turn, dy] = thrown(side, dir)
      expect(dy * turn * dir).toBeGreaterThan(0.4)
    }
    expect(thrown(1, 1, -WHIRL * 1.5)[1]).toBe(0)
  })
  it('wanders over the court, and is away from the middle at a serve', () => {
    const seen = Array.from({ length: 3600 }, (_, now) => whirlOf(drift({ twister: true, now }))!)
    for (const axis of ['x', 'y'] as const) expect(Math.max(...seen.map((w) => w[axis])) - Math.min(...seen.map((w) => w[axis]))).toBeGreaterThan(0.6)
    expect(Math.abs(seen[0].y)).toBeGreaterThan(WHIRL * 2)
  })
})

describe('Chaos', () => {
  /** What it picks for each point of a long match. */
  const picks = (custom: string, seed = 3) => {
    const m = new Match(seed, { custom, target: 99 })
    const seen: (Anomaly | null)[] = []
    for (let i = 0; i < 40; i++) {
      seen.push(m.twist)
      lose(m, i % 2 ? 1 : 0)
    }
    return seen.map((t) => t?.name)
  }
  it('plays every point by another anomaly, and by all of them in the end', () => {
    const seen = picks(chaos.custom)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1])
    expect(new Set(seen)).toEqual(new Set(Object.values<Anomaly>(ANOMALIES).filter((m) => m !== chaos).map((m) => m.name)))
  })
  it('leaves out what is on already or would change nothing', () => {
    const seen = picks('powerups:off, light:ball, chaos:on')
    expect(seen).not.toContain('Moving net')
    expect(seen).not.toContain('Long night')
  })
  it('takes an anomaly back when the point is over', () => {
    const m = new Match(3, { custom: chaos.custom, target: 99 })
    for (let i = 0; i < 40; i++) {
      const alone = new Match(3, { custom: m.twist!.custom })
      const { chaos: _, ...terms } = m.terms
      expect(terms).toEqual((({ chaos: _, ...rest }) => rest)(alone.terms))
      expect([m.sky.open, m.sky.fall, m.sky.stars.length, m.sky.drift?.zones, m.p[0].shield]).toEqual([alone.sky.open, alone.sky.fall, alone.sky.stars.length, alone.sky.drift?.zones, alone.p[0].shield])
      lose(m, 0)
    }
  })
  it('gives time to read what comes', () => {
    expect(new Match(1, { custom: chaos.custom }).wait).toBeGreaterThan(2)
    expect(new Match(1).wait).toBeLessThan(1.5)
  })
})

describe('bots can play', () => {
  it.each(FRESH)('$name, and the better one wins', ({ custom }) => {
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

describe('changing the rules in the middle of a point', () => {
  const all = Object.values<Anomaly>(ANOMALIES).filter((m) => m !== chaos).map((m) => m.custom).join(', ')
  const ball = () => ({ ...shoot(0, 0.2, 1, 0.3, 'curl', 1), id: 1 })
  /** What the court looks like, without where things are. */
  const court = (m: Match) => ({ stars: m.sky.stars.length, zones: zonesOf(m.sky.drift).length, twister: !!whirlOf(m.sky.drift), open: m.sky.open, falls: m.sky.fall > 0, shields: m.p.map((p) => p.shield), night: m.terms.night })
  it('puts every anomaly on the court at once, and the ball flies on from where it is', () => {
    const m = playing('', ball())
    m.adjust(all)
    expect(court(m)).toEqual({ stars: 2, zones: 2, twister: true, open: true, falls: true, shields: [true, true], night: true })
    expect(m.balls.map(({ id, x, y }) => [id, x, y])).toEqual([[1, 0, 0.2]])
    expect(m.balls[0].bend).toBeCloseTo(ball().bend * 2)
    m.step(rest, rest)
    expect(m.balls.filter((b) => b.loose)).toHaveLength(2)
  })
  it('takes them away again', () => {
    const m = playing(all, ball())
    for (let i = 0; i < 30; i++) m.step(rest, rest)
    expect(m.net).not.toBe(0)
    m.adjust('')
    expect(court(m)).toEqual(court(new Match(1)))
    expect(m.net).toBe(0)
  })
  it('leaves the others where they are', () => {
    const m = playing('stars:twin, zones:slow', ball())
    const before = [m.sky.stars, zonesOf(m.sky.drift)]
    m.adjust('stars:twin, zones:slow, twister:on, spin:wild')
    expect([m.sky.stars, zonesOf(m.sky.drift)]).toEqual(before)
  })
})

import { describe, expect, it, vi } from 'vitest'
import type { Sound } from '../src/audio/sound'
import { lightOn, Match, shoot } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'
import type { Gfx } from '../src/gfx/gfx'
import { Fireworks } from '../src/play/fireworks'

/** A match at Midnight in which `hits` balls have just been returned, the last one as hit number `rally`, `ticks` ago. */
function after(rally: number, { hits = 1, ticks = 18, flip = false, y = 0 } = {}) {
  const m = new Match(1, { custom: TWISTS.midnight.custom })
  m.wait = 0
  m.rally = rally - hits
  for (let i = 0; i < hits; i++) {
    const side = flip ? 1 : -1
    m.balls = [shoot(side * 0.955, y, side, 0, 'set', 0)]
    m.p[flip ? 1 : 0].y = y
    m.step({ to: y * 1000, boost: false }, { to: y * 1000, boost: false })
  }
  m.balls = []
  for (let i = 0; i < ticks; i++) m.step({ to: 0, boost: false }, { to: 0, boost: false })
  return m
}
/** How many shapes are drawn, and how far apart the outermost ones are. */
function seen(m: Match, f = new Fireworks()) {
  const xs: number[] = []
  let shapes = 0
  const see = (x: number) => { shapes++; xs.push(x) }
  f.draw({ line: see, disc: see, court: { disc: see }, at: (x: number, y: number) => [x, y] } as unknown as Gfx, m, 1)
  return { shapes, width: xs.length ? Math.max(...xs) - Math.min(...xs) : 0 }
}
const middle = (m: Match) => lightOn(m.lamps(), 0, 0)

describe('fireworks', () => {
  it('grow with the rally, up to a point', () => {
    const [first, half, longest, longer] = [1, 8, 16, 200].map((rally) => seen(after(rally)).width)
    expect(half).toBeGreaterThan(first * 1.5)
    expect(longest).toBeGreaterThan(half)
    expect(longer).toBeCloseTo(longest, 1)
  })
  it('sound bigger as well', () => {
    const loud = (rally: number) => {
      let total = 0
      new Fireworks().boom({ thud: (v: number) => { total += v }, note: (_: number, o: { vol: number }) => { total += o.vol } } as unknown as Sound, rally, 0)
      return total
    }
    expect(loud(20)).toBeGreaterThan(loud(1))
  })
  it('stay where they are with reduced motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.resetModules()
    const calm = new (await import('../src/play/fireworks')).Fireworks()
    vi.unstubAllGlobals()
    const early = seen(after(10, { ticks: 10 }), calm)
    expect(seen(after(10, { ticks: 40 }), calm)).toEqual(early)
    expect(early.shapes).toBeGreaterThan(0)
  })
  it('light the court around them, more of it as the rally grows, and then it is dark again', () => {
    const [first, late] = [1, 12].map((rally) => middle(after(rally)))
    expect(first).toBeGreaterThan(0.15)
    expect(late).toBeGreaterThan(first * 1.5)
    expect(middle(after(12, { ticks: 120 }))).toBe(0)
  })
  it('give both players the same light', () => {
    const [mine, theirs] = [false, true].map((flip) => after(5, { flip, y: 0.21 }).lamps())
    expect(theirs).toEqual(mine.map((l) => ({ ...l, x: -l.x })))
  })
  it('do not flicker, however fast the hits come', () => {
    const seen: number[] = []
    const m = after(6)
    for (let i = 0; i < 240; i++) {
      if (i % 15 === 0) m.balls = [i % 30 ? shoot(0.955, 0.1, 1, 0, 'set', 0) : shoot(-0.955, 0.1, -1, 0, 'set', 0)]
      m.rally = 6
      m.step({ to: 100, boost: false }, { to: 100, boost: false })
      m.balls = m.balls.filter((b) => Math.abs(b.x) > 0.95)
      if (i > 120) seen.push(middle(m))
    }
    expect(Math.min(...seen) / Math.max(...seen)).toBeGreaterThan(0.75)
  })
  it('burn out, and never pile up', () => {
    const f = new Fireworks()
    for (let i = 0; i < 9; i++) f.score(1, 0, [1, 1, 1])
    f.update(0.3)
    expect(seen(after(200, { hits: 50, ticks: 5 }), f).shapes).toBeLessThan(800)
    f.update(2)
    expect(seen(after(200, { hits: 50, ticks: 120 }), f).shapes).toBe(0)
  })
  it('go off for hits at Midnight and in no other match', () => {
    const m = new Match(1)
    m.wait = 0
    m.balls = [shoot(-0.955, 0, -1, 0, 'set', 0)]
    m.step({ to: 0, boost: false }, { to: 0, boost: false })
    expect([m.rally, m.shells]).toEqual([1, []])
  })
})

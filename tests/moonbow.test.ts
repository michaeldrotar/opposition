import { describe, expect, it } from 'vitest'
import { BOW, END, endsOf, riding } from '../src/core/moonbow'
import { FACE, Match, TICK, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'

const away: Input = { to: 480, boost: false }
/** The ends are about to turn, so that they hardly move. */
const setup = () => {
  const m = new Match(1, { custom: TWISTS.moonbow.custom })
  m.wait = 0
  m.rally = 1
  m.sky = { ...m.sky, bow: { ...m.sky.bow!, from: 0.25 } }
  return m
}
/** Player 0 shoots at this end, `off` to the side of its middle, in parts of how big it is. The ball flies level, from close to it. */
function shot(end: 0 | 1, off = 0) {
  const m = setup()
  const { x, y } = endsOf(m.sky.bow!)[end]
  m.balls = [m.launch(x - 0.13, y + off * BOW, 1, 0, 'set', 0)]
  return m
}
const until = (m: Match, done: () => boolean) => { for (let i = 0; i < 600 && !done(); i++) m.step(away, away) }
const ride = (m: Match) => { until(m, () => riding(m.balls[0])); until(m, () => !riding(m.balls[0])); return m.balls[0] }

describe('Moonbow', () => {
  it('takes a ball from the near end to the far one, from where it goes on faster', () => {
    const m = shot(0)
    const before = m.balls[0].quick
    const b = ride(m)
    const [, far] = endsOf(m.sky.bow!)
    expect([b.x, b.y, b.dir]).toEqual([expect.closeTo(far.x, 4), expect.closeTo(far.y, 4), 1])
    expect(b.quick).toBeGreaterThan(before * 1.5)
  })
  it('sends a ball from the far end back to whoever hit it, who has to return it', () => {
    const m = shot(1)
    const b = ride(m)
    expect([b.x, b.dir]).toEqual([expect.closeTo(-END, 4), -1])
    m.p[0].y = b.y > 0 ? -0.48 : 0.48
    until(m, () => m.score[0] + m.score[1] > 0)
    expect(m.score).toEqual([0, 1])
  })
  it('lets a ball leave to the side on which it came in, more so further out', () => {
    const out = [-0.9, -0.4, 0.4, 0.9].map((off) => { const { dx, dy } = ride(shot(0, off)); return dy / dx })
    expect(out).toEqual([...out].sort((a, b) => a - b))
    expect([out[1] < -0.2, out[2] > 0.2]).toEqual([true, true])
  })
  it('takes along no ball that misses its ends, no serve, and none a second time', () => {
    const missed = shot(0, 1.3)
    until(missed, () => missed.balls[0].x > 0)
    const served = setup()
    const [, { x, y }] = endsOf(served.sky.bow!)
    served.balls[0] = { ...served.balls[0], x: x - 0.12, y, dx: 1, dy: 0, dir: 1 }
    until(served, () => served.balls[0].x > x)
    for (const m of [missed, served]) expect(m.events.filter(({ type }) => type === 'ride')).toEqual([])
    const again = shot(1)
    until(again, () => again.balls[0].x < -0.9)
    expect(again.events.filter(({ type }) => type === 'ride')).toHaveLength(1)
  })
  it('shows how a ball will leave only once it rides, and then exactly', () => {
    const m = shot(0, 0.7)
    const lands = (straight: boolean) => m.trace(m.balls[0], straight).y
    expect(Math.abs(lands(true) - lands(false))).toBeGreaterThan(0.2)
    until(m, () => riding(m.balls[0]))
    const { y, t } = m.trace(m.balls[0], true)
    const from = m.tick
    m.p[1].y = y > 0 ? -0.48 : 0.48
    until(m, () => m.balls[0].x >= FACE)
    expect(m.balls[0].y).toBeCloseTo(y, 1)
    expect((m.tick - from) * TICK).toBeCloseTo(t, 6)
  })
})

import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { FACE, Match, shoot, type Ball, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'

const at = (y: number): Input => ({ to: Math.round(y * 1000), boost: false })
const rest = at(0)
/** The first serve, with one egg in the middle of the court that has been hit this often, and this ball. */
function egg(cracks: number, ball: Ball) {
  const m = new Match(1, { custom: TWISTS.starlings.custom })
  m.wait = 0
  m.balls = [ball]
  m.sky = { ...m.sky, nest: { eggs: [{ id: 1, x: 0, y: 0, cracks, from: 0 }], now: 0 } }
  return m
}
const until = (m: Match, done: () => boolean, inputs: [Input, Input] = [rest, rest]) => { while (!done()) m.step(...inputs) }
const mine = () => shoot(-FACE, 0, 1, 0, 'set', 0)

describe('Starlings', () => {
  it('begins every serve with four eggs that are as far from one player as from the other', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { eggs } = new Match(seed, { custom: TWISTS.starlings.custom }).sky.nest!
      expect(eggs).toHaveLength(4)
      for (const { x, y } of eggs) expect(eggs).toContainEqual(expect.objectContaining({ x: -x, y: -y }))
    }
  })
  it('sends a ball back that meets an egg head-on, and lets one pass that misses it', () => {
    const [back, past] = [egg(0, mine()), egg(0, shoot(-FACE, 0.3, 1, 0, 'set', 0))]
    until(back, () => back.balls[0].dir < 0)
    expect(back.balls[0].x).toBeLessThan(0)
    expect(back.sky.nest!.eggs).toMatchObject([{ cracks: 1 }])
    until(past, () => past.balls[0].x > 0.5)
    expect([past.balls[0].dir, past.sky.nest!.eggs[0].cracks]).toEqual([1, 0])
  })
  it('gives the point to the other player if somebody misses their own shot', () => {
    const m = egg(0, mine())
    until(m, () => m.score[0] + m.score[1] > 0, [at(0.48), rest])
    expect(m.score).toEqual([0, 1])
  })
  it('makes the paddle of whoever opens an egg longer, until the next serve', () => {
    const m = egg(1, mine())
    const usual = m.half(0)
    until(m, () => !m.sky.nest!.eggs.length)
    expect([m.half(0) / usual, m.half(1) / usual]).toEqual([expect.closeTo(1.2), 1])
    // It now reaches a ball that it would have missed.
    m.balls = [shoot(-0.8, usual + 0.035, -1, 0, 'set', 0)]
    until(m, () => m.balls[0].dir > 0)
    until(m, () => m.score[0] + m.score[1] > 0, [rest, at(-0.48)])
    expect(m.half(0)).toBe(usual)
  })
  it('lays new eggs in a long rally, which balls fly through at first', () => {
    const m = egg(0, mine())
    m.sky = { ...m.sky, nest: { eggs: [], now: 0 } }
    m.balls = []
    until(m, () => m.sky.nest!.eggs.length > 0)
    const [{ x, y }] = m.sky.nest!.eggs
    const over = () => m.trace(shoot(x - 0.2, y, 1, 0, 'set', 0)).dir
    expect([m.sky.nest!.eggs.length, over()]).toEqual([2, 1])
    for (let i = 0; i < 120; i++) m.step(rest, rest)
    expect(over()).toBe(-1)
  })
  it('is known to whoever works out where a ball lands', () => {
    for (const y of [-0.06, 0.04, 0.09]) {
      const m = egg(0, shoot(-FACE, y, 1, 0, 'set', 0))
      const [ball] = m.balls
      const land = m.trace(ball)
      until(m, () => ball.x * ball.dir >= FACE, [at(land.y > 0 ? -0.48 : 0.48), at(land.y > 0 ? -0.48 : 0.48)])
      expect([ball.dir, ball.y]).toEqual([land.dir, land.y])
    }
  })
  it('doesn’t send a bot after a ball that an egg will turn around', () => {
    const goes = (y: number) => {
      const m = egg(0, shoot(-0.5, -0.3, 1, 0, 'set', 0))
      m.sky.nest!.eggs[0].y = y
      return new Bot({ ...LEVELS[6], react: 0 }, 1, 1).think(m).to
    }
    expect(goes(0)).toBeLessThan(-200)
    expect(Math.abs(goes(-0.3))).toBeLessThan(50)
  })
})

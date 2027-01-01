import { describe, expect, it } from 'vitest'
import { appetite, grow, yieldOf, type Fruit } from '../src/core/harvest'
import { Match, shoot, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'
import type { Gfx } from '../src/gfx/gfx'
import { Harvest } from '../src/play/harvest'

const { custom } = TWISTS.harvest
const at = (y: number): Input => ({ to: Math.round(y * 1000), boost: false })
/** Fruit in the middle of the court, which is ripe after two hits. */
const fruit = (x: number, from = 0): Fruit => ({ x, y: 0, kind: 0, from })
/** A ball flies straight across the court towards player 1, with this much on it, in a rally of `rally` hits. */
function across(crop: Fruit[], { load = 0, rally = 2, returned = false, flip = false, watch = (_: Match) => {} } = {}) {
  const m = new Match(1, { custom, flip })
  const side = flip ? -1 : 1
  m.wait = 0
  m.rally = rally
  m.motes = []
  m.crop = crop
  m.balls = [{ ...shoot(-0.9 * side, 0, side as 1 | -1, 0, 'set', 0), load }]
  const [first] = m.balls
  const away = at(returned ? 0 : 0.48)
  for (const p of m.p) p.y = returned ? 0 : 0.48
  const over = () => m.score[0] + m.score[1] > 0 || (returned && !m.balls.includes(first))
  while (!over()) { m.step(away, away); watch(m) }
  return m
}

describe('Harvest', () => {
  it('gives whoever wins the point one more for every ripe fruit that the ball flew through', () => {
    expect(across([]).score).toEqual([1, 0])
    const m = across([fruit(-0.4), fruit(0.3), fruit(0.5)])
    expect(m.score).toEqual([4, 0])
    expect(m.events.find((e) => e.type === 'point')).toMatchObject({ who: 0, worth: 4 })
    expect(across([fruit(-0.4), fruit(0.3)], { flip: true }).score).toEqual([0, 3])
  })
  it('leaves fruit alone that is not ripe, or that the ball does not touch', () => {
    const { score } = across([fruit(-0.4, 1), { ...fruit(0.3), y: 0.2 }])
    expect(score).toEqual([1, 0])
  })
  it('fills a ball with four', () => {
    expect(across([fruit(-0.4), fruit(0.3)], { load: 3 }).score).toEqual([5, 0])
  })
  it('lets the ball keep its fruit when somebody returns it', () => {
    expect(across([fruit(0.3)], { returned: true }).balls.map((b) => [b.dir, b.load])).toEqual([[-1, 1]])
  })
  it('ripens the same fruit for both players, as far from one as from the other', () => {
    const [a, b] = [false, true].map((flip) => new Match(9, { custom, flip }).crop)
    expect(a.map(({ x, y }) => [-x, -y]).reverse()).toEqual(a.map(({ x, y }) => [x, y]))
    expect(b.map((f) => ({ ...f, x: -f.x }))).toEqual(a)
  })
  it('never has more than four on the court', () => {
    let crop: Fruit[] = []
    for (let i = 0; i < 9; i++) crop = grow(crop, i, 1, Math.random)
    expect(crop).toHaveLength(4)
  })
  it('is only there on its holiday', () => {
    expect([new Match(1).crop, new Match(1, { custom: TWISTS.snow.custom }).crop]).toEqual([[], []])
  })
})

describe('a bot', () => {
  it('counts the fruit on the way of a shot, as far as there is room on the ball', () => {
    const path = Array.from({ length: 101 }, (_, i): [number, number] => [-1 + i / 50, 0])
    expect([0, 3, 4].map((load) => yieldOf([fruit(-0.4), fruit(0.3), fruit(0.6, 1)], 2, load, path))).toEqual([2, 1, 0])
  })
  it('wants no more once the point wins the match, and more than usual if it would lose it', () => {
    const [usual, wins, loses] = [appetite(3, 3, 15, 1), appetite(13, 14, 15, 1), appetite(3, 14, 15, 0)]
    expect(wins).toBeLessThan(0)
    expect(loses).toBeGreaterThan(usual)
  })
})

/** Something to draw on, which only takes note of this. */
const picture = (notes: object) => new Proxy({ time: 0, court: { line() {}, disc() {} }, at: (x: number, y: number) => [x, y], ...notes } as object, { get: (o, key) => (o as Record<PropertyKey, unknown>)[key] ?? (() => {}) }) as unknown as Gfx

it('the court hides the fruit of a veiled ball only where it hides the ball', () => {
  const seen = (dark: boolean, who: 0 | 1, x: number) => {
    const m = new Match(1, { custom })
    m.crop = []
    m.balls = [{ ...shoot(x, 0, 1, 0, 'set', 0), load: 2, dark }]
    const court = new Harvest()
    let most = 0
    const g = picture({ disc: (...a: number[]) => { most = Math.max(most, a[4]) } })
    for (const at of [x - 0.2, x]) { Object.assign(m.balls[0], { x: at, px: at }); court.update(m, 1, 1 / 60) }
    court.draw(g, m, who)
    return most
  }
  const usual = seen(false, 0, -0.4)
  expect([seen(true, 0, -0.4), seen(true, 1, -0.4)]).toEqual([usual, usual])
  // Past the net, whoever hit it still sees it a little.
  expect(seen(true, 0, 0.6)).toBeGreaterThan(0)
  expect(seen(true, 0, 0.6)).toBeLessThan(usual)
  expect(seen(true, 1, 0.6)).toBe(0)
})
it('the court shows what the point is worth while the ball carries something', () => {
  const court = new Harvest()
  const written: string[] = []
  const g = picture({ text: (s: string) => written.push(s) })
  const show = (m: Match) => { if (m.balls[0] && !m.score[0]) { court.update(m, 1, 1 / 60); court.draw(g, m) } }
  across([fruit(-0.4), fruit(0.3)], { watch: show })
  expect([...new Set(written)]).toEqual(['+2', '+3'])
})

import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { judge, seedOf, toMoves, VERSION } from '../src/core/referee'
import { bodiesOf } from '../src/core/pair'
import { FACE, Match, shoot, type Ball, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'
import { apart } from '../src/play/valentines'

const { custom } = TWISTS.double
const at = (y: number, boost = false): Input => ({ to: Math.round(y * 1000), boost })
/** A match with two balls about to reach the middle of player 1’s side, where the paddle is at `y`. */
function coming(y: number) {
  const m = new Match(1, { custom })
  m.wait = 0
  // They get there about as far from each other as they can be.
  m.balls = [{ ...shoot(0.9, 0, 1, 0, 'set', 0), turn: 1 }]
  Object.assign(m.p[1], { y, py: y, past: Array(8).fill(y) })
  return m
}
const until = (m: Match, done: () => boolean, input = at(0)) => { for (let i = 0; i < 600 && !done(); i++) m.step(at(-0.48), input) }
const returned = (m: Match) => m.balls.filter((b) => b.dir < 0)

describe('Double star', () => {
  it('serves two balls that circle each other and arrive side by side', () => {
    const m = new Match(3, { custom })
    m.wait = 0
    const [ball] = m.balls
    const seen = new Set<string>()
    let last: ReturnType<typeof bodiesOf> = []
    while (Math.abs(ball.x) < FACE) {
      last = bodiesOf(ball)
      expect(last.map((o) => o.x + 0).reduce((a, b) => a + b) / 2).toBeCloseTo(ball.x)
      if (Math.abs(ball.x) < 0.7) seen.add(`${last[0].x > last[1].x} ${last[0].y > last[1].y}`)
      m.step(at(0.48), at(0.48))
    }
    expect(seen.size).toBe(4)
    expect(last[0].x).toBeCloseTo(last[1].x, 1)
  })
  it('sends both back together if the paddle meets both', () => {
    const m = coming(0)
    until(m, () => m.rally > 0)
    expect(returned(m).map(({ turn }) => turn !== undefined)).toEqual([true])
    expect(m.score).toEqual([0, 0])
  })
  it('parts them with a boost: one flies ahead, and the other follows more than a second later', () => {
    const m = coming(0)
    m.p[1].hot = 1
    m.step(at(0), at(0))
    until(m, () => m.rally > 0)
    const [first, second] = returned(m).map((b) => m.trace(b)).sort((a, b) => a.t - b.t)
    expect(returned(m).map(({ turn }) => turn)).toEqual([undefined, undefined])
    expect(second.t - first.t).toBeGreaterThan(1)
    expect(Math.abs(second.y - first.y)).toBeGreaterThan(0.1)
  })
  it('returns only the one that the paddle meets, and the other is a point', () => {
    const m = coming(0.16)
    until(m, () => m.score[0] > 0, at(0.16))
    expect(m.score).toEqual([1, 0])
    expect(returned(m).map(({ turn }) => turn)).toEqual([undefined])
  })
  it('counts both if both get past, and then serves two again', () => {
    const m = coming(0.48)
    until(m, () => m.wait > 0, at(0.48))
    expect(m.score).toEqual([2, 0])
    expect(m.balls.map(({ turn }) => turn !== undefined)).toEqual([true])
  })
  it('never deals a Split', () => {
    expect(new Match(1, { custom }).terms.motes).not.toContain('split')
    expect(new Match(1).terms.motes).toContain('split')
  })
  it('draws both, each where the rules have it', () => {
    const ball: Ball = { ...shoot(0.1, 0.2, 1, 0, 'set', 0), id: 7, turn: 2 }
    expect(apart(ball).map(({ x, y }) => ({ x, y }))).toEqual(bodiesOf(ball))
    expect(new Set(apart(ball).map(({ id }) => id)).size).toBe(2)
    expect(apart({ ...ball, turn: undefined })).toHaveLength(1)
  })
  it('plays out the same when the database checks it', () => {
    const began = 1_800_000_000_000
    const m = new Match(seedOf(began), { custom })
    const [you, ai] = [new Bot(LEVELS[5], 0, 9), new Bot(LEVELS[3], 1, seedOf(began))]
    const moves: Input[] = []
    while (m.winner === null) {
      moves.push(you.think(m))
      m.step(moves.at(-1)!, ai.think(m))
    }
    expect(judge({ version: VERSION, custom, level: 3, began, moves: toMoves(moves) })).toBe(m.winner === 0)
  })
})

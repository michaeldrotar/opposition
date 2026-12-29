import { describe, expect, it, vi } from 'vitest'
import { Match, TICK, WALK } from '../src/core/sim'
import { next, type Way } from '../src/play/focus'
import { Hands } from '../src/play/hands'
import { steer } from '../src/play/pad'

vi.stubGlobal('matchMedia', () => ({ matches: false }))
vi.stubGlobal('addEventListener', () => {})

/** How far a paddle gets in 12 ticks while a player does something. */
function moved(play: (hands: Hands) => void, custom = '') {
  const match = new Match(1, { custom })
  const hands = new Hands({ addEventListener() {} } as unknown as HTMLElement, () => 0, () => true)
  play(hands)
  for (let i = 0; i < 12; i++) match.step(hands.read(match), { to: 0, boost: false })
  return match.p[0].y
}

describe('a stick', () => {
  it('rests in the middle, is slow near it and reaches full speed before the end', () => {
    expect(steer(0.15)).toBe(0)
    expect(steer(-0.95)).toBe(-1)
    expect(steer(0.5)).toBeGreaterThan(0.1)
    expect(steer(0.5)).toBeLessThan(0.4)
    expect(steer(-0.5)).toBe(-steer(0.5))
  })
  it.each([0.05, 0.3, 0.8])('moves the paddle at %f of its speed', (lean) => {
    for (const [custom, speed] of [['', 1], ['paddle:200', 2]] as const) expect(Math.abs(moved((hands) => hands.lean(0, lean), custom) - lean * WALK * speed * TICK * 12)).toBeLessThan(0.001)
  })
  it('is no faster than a key at its end, nor in a boost', () => {
    const key = (hands: Hands) => void hands.key('ArrowDown', true)
    const stick = (lean: number) => (hands: Hands) => hands.lean(0, lean)
    expect(moved(stick(1))).toBe(moved(key))
    expect(moved((hands) => { stick(0.3)(hands); hands.boost() })).toBe(moved((hands) => { key(hands); hands.boost() }))
  })
})

describe('the focus', () => {
  const box = (left: number, top: number, width = 100) => ({ left, top, right: left + width, bottom: top + 40 })
  // A line of three, a wide one and a line of two.
  const boxes = [box(0, 0), box(110, 0), box(220, 0), box(0, 50, 320), box(0, 100), box(220, 100)]
  it.each<[Way, number, number]>([
    ['right', 0, 1], ['right', 2, 3], ['right', 5, 0], ['left', 0, 5],
    ['down', 2, 3], ['down', 3, 4], ['up', 5, 3], ['up', 3, 0], ['down', 5, 2], ['up', 0, 4],
  ])('goes %s from %i to %i', (way, from, to) => expect(next(boxes, from, way)).toBe(to))
  it('does not mix a row with what sticks to the bottom of the screen above it', () => {
    expect(next([box(0, 0), box(110, 0), box(0, 10, 320)], 0, 'down')).toBe(2)
  })
})

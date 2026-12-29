import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { Match, shoot, type Ball, type Input } from '../src/core/sim'

/** A bot that decides at once and makes no mistakes, on the right. It only plays plain shots. */
const keen = () => new Bot({ ...LEVELS[6], react: 0, miss: 0, spin: 0, attack: 0 }, 1, 1)
const rest: Input = { to: 0, burst: false }
function playing(custom: string, ...balls: Ball[]) {
  const m = new Match(1, { custom })
  m.wait = 0
  m.balls = balls
  return m
}
/** What the bot does about a ball that comes at it, with the other paddle at `y` and `lamps` there as well. */
function answer(custom: string, y: number, prepare: (m: Match) => void = () => {}, bot = keen()) {
  const m = playing(custom, shoot(0.5, 0.1, 1, 0, 'set', 0))
  m.p[0].y = y
  prepare(m)
  return bot.think(m).to
}
const depends = (custom: string, prepare?: (m: Match) => void) => answer(custom, 0.4, prepare) !== answer(custom, -0.4, prepare)

describe('a bot knows where the other paddle is', () => {
  it('whenever it is light', () => expect(depends('')).toBe(true))
  it('in the dark only while light falls on it', () => {
    expect(depends('light:ball')).toBe(false)
    // A ball beside each place that it could be in.
    const near = (m: Match) => m.balls.push(shoot(-0.8, 0.4, -1, 0, 'set', 0), shoot(-0.8, -0.4, -1, 0, 'set', 0))
    expect(depends('light:ball', near)).toBe(true)
  })
  it('by the light of a firework, until that fades', () => {
    const shell = (ticks: number) => (m: Match) => {
      m.shells = [{ x: -0.5, y: 0, rally: 12, big: 1, r: 0.4, at: 0 }]
      m.tick = ticks
    }
    expect([18, 112].map((ticks) => depends('light:ball, event:midnight', shell(ticks)))).toEqual([true, false])
  })
  it('from the last time that it saw it', () => {
    const remembers = (y: number) => {
      const bot = keen()
      const m = playing('light:ball', shoot(-0.8, y, -1, 0, 'set', 0))
      m.p[0].y = y
      bot.think(m)
      // It has moved since.
      return answer('light:ball', 0, undefined, bot)
    }
    expect(remembers(0.4)).not.toBe(remembers(-0.4))
  })
})

describe('a bot knows of a ball', () => {
  /** Where it goes for a ball at the far wall, once it has seen it or not. */
  const goes = (custom: string, hide: (m: Match, b: Ball) => void) => {
    const ball = shoot(0.3, -0.3, 1, -0.4, 'set', 0)
    const m = playing(custom, ball)
    hide(m, ball)
    return keen().think(m).to
  }
  it('that it can see, or sees with a Lantern', () => {
    expect(goes('', () => {})).not.toBe(0)
    expect(goes('', (m, b) => { b.dark = true; m.p[1].lantern = 1 })).not.toBe(0)
  })
  it('not if it is veiled and past the net, wherever the net is', () => {
    expect(goes('', (_, b) => { b.dark = true })).toBe(0)
    expect(goes('net:drifts', (m, b) => { b.dark = true; m.net = 0.4 })).not.toBe(0)
  })
  it('that a Veil has hidden since by what it last saw', () => {
    const m = playing('', { ...shoot(-0.3, 0.1, 1, 0.3, 'set', 0), dark: true })
    const bot = keen()
    while (m.balls[0].x < 0.5) { m.step(rest, rest); bot.think(m) }
    const before = bot.think(m).to
    // Nobody can see that it has turned.
    m.balls[0].dy = -0.8
    expect(bot.think(m).to).toBe(before)
  })
})

import { describe, expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { changesOf, choicesOf, customOf, describe as told, madeOf, SHOWN } from '../src/core/custom'
import { ANOMALIES } from '../src/core/anomalies'
import type { MoteKind } from '../src/core/powerups'
import { LIM, Match, shoot, trace, type Input } from '../src/core/sim'
import { TWISTS } from '../src/core/twists'

const rest: Input = { to: 0, boost: false }
const far: Input = { to: Math.round(LIM * 1000), boost: false }
/** A match by custom rules, with nothing on the court yet. */
function empty(custom: string) {
  const m = new Match(1, { custom })
  m.wait = 0
  m.balls = []
  return m
}
const run = (m: Match, ticks: number, input = rest) => { for (let i = 0; i < ticks; i++) m.step(input, rest) }
/** Let a ball past player `who`. */
function lose(m: Match, who: 0 | 1) {
  m.wait = 0
  m.balls = [shoot(who ? 0.9 : -0.9, 0.5, who ? 1 : -1, 0, 'set', 0)]
  for (let i = 0; i < 60 && m.wait <= 0 && m.winner === null; i++) m.step({ to: -300, boost: false }, { to: -300, boost: false })
}

describe('the text of a custom game', () => {
  it('is the same for the same game, and empty for the standard one', () => {
    expect(customOf('stamina:off, points:3')).toBe(customOf('points:3, stamina:off, ball:normal'))
    expect([customOf(''), customOf('ball:normal'), customOf('points:7, ball:100, ball:fast, points:16, balls:2, toString:x, <b>')]).toEqual(['', '', ''])
  })
  it('leaves out what makes no difference', () => {
    expect(customOf('powerups:off, net:drifts')).toBe('powerups:off')
  })
  it('never has a holiday in it when somebody makes one', () => {
    for (const { custom } of Object.values(TWISTS)) expect(madeOf(custom)).toBe(custom.replace(/(, )?event:\w+/, ''))
  })
  it('has a name and a drawing of its own for every change', () => {
    const all = SHOWN.flatMap((key) => choicesOf(key).filter(([value]) => value !== 'normal').map(([value]) => changesOf(`${key}:${value}`)))
    for (const changes of all) expect(changes).toHaveLength(1)
    expect(new Set(all.map(([{ name }]) => name)).size).toBe(all.length)
    expect(new Set(all.map(([{ icon }]) => icon.draw)).size).toBe(all.length)
  })
  it('says what every anomaly does, and all of them together', () => {
    for (const { custom, about } of Object.values(ANOMALIES)) expect(changesOf(custom)[0].about).toBe(about)
    expect(changesOf(Object.values(ANOMALIES).map(({ custom }) => custom).join(', '))[0].about).toContain('Every anomaly at once')
  })
  it('has words for players', () => {
    expect(told('points:9, boosts:2, stars:twin')).toEqual(['First to 9', 'Two boosts in store', 'Twin wells'])
    expect(told()).toEqual([])
  })
  it('names the changes in one order, and all anomalies as one', () => {
    const all = Object.values(ANOMALIES)
    expect(told([...all.slice(1).map(({ custom }) => custom), 'powerups:half', 'points:9'].join(', '))).toEqual(['First to 9', 'Half the power-ups', ...all.slice(1).map(({ name }) => name)])
    expect(told([...all.map(({ custom }) => custom), 'ball:80'].join(', '))).toEqual(['Slow ball', 'Absolute chaos'])
    expect(told(all.filter(({ name }) => name !== 'Chaos').map(({ custom }) => custom).join(', '))).toEqual(['Absolute chaos'])
  })
  it('switches on every anomaly, each by itself and all at once', () => {
    const all = Object.values(ANOMALIES).map(({ custom }) => custom)
    for (const custom of all) expect(customOf(custom)).toBe(custom)
    expect(customOf(all.join(', ')).split(', ').sort()).toEqual([...all].sort())
  })
})

describe('paddles', () => {
  it('go as fast as was chosen', () => {
    const ticks = (custom: string) => {
      const m = empty(custom)
      while (m.p[0].y < LIM - 0.001) m.step(far, rest)
      return m.tick
    }
    const times = ['paddle:70', '', 'paddle:200'].map(ticks)
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(new Set(times).size).toBe(3)
  })
  it('keep going without stamina', () => {
    const m = empty('stamina:off')
    for (let i = 0; i < 10; i++) run(m, 120, { to: i % 2 ? 400 : -400, boost: false })
    expect(m.p[0]).toMatchObject({ y: 0.4, stamina: 1, tired: false })
  })
  it('reach as far as they are long', () => {
    const reach = (custom: string) => {
      const m = empty(custom)
      m.balls = [shoot(-0.8, 0.14, -1, 0, 'set', 0)]
      run(m, 20)
      return m.rally
    }
    expect([reach('size:60'), reach(''), reach('size:160')]).toEqual([0, 0, 1])
  })
})

describe('boosts', () => {
  /** Ask for one every half second. */
  const boosts = (custom: string, seconds: number) => {
    const m = empty(custom)
    for (let i = 0; i < 60 * seconds; i++) m.step({ to: i % 60 < 30 ? 300 : -300, boost: i % 30 === 1 }, rest)
    return m.events.filter((e) => e.type === 'boost').length
  }
  it('can be used one after the other for as long as there are any in store', () => {
    expect(['boosts:0', '', 'boosts:2', 'boosts:3'].map((custom) => boosts(custom, 4))).toEqual([0, 1, 2, 3])
  })
  it('come back one after the other, each as fast as the only one', () => {
    const back = (custom: string) => {
      const m = empty(custom)
      m.p[0].charge = 0
      const at: number[] = []
      for (let i = 0; i < 60 * 40; i++) {
        const before = Math.floor(m.p[0].charge)
        m.step(rest, rest)
        if (Math.floor(m.p[0].charge) > before) at.push(Math.round(m.tick / 60))
      }
      return at
    }
    expect(back('')).toEqual([11])
    expect(back('boosts:3')).toEqual([11, 22, 33])
  })
})

describe('the ball', () => {
  const SPEEDS = ['ball:60', 'ball:80', '', 'ball:135', 'ball:165', 'ball:200']
  it('takes less time the faster it is, by far from end to end', () => {
    const times = SPEEDS.map((custom) => trace(new Match(1, { custom }).balls[0]).t)
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(times[0] / times[5]).toBeGreaterThan(3)
  })
  it('cannot skip past a paddle, however fast and steep', () => {
    for (const custom of ['ball:200', 'ball:200, rally:fast']) for (let x = -0.7; x > -0.96; x -= 0.007) {
      const m = empty(custom)
      // As fast as a long rally and two Quickens make it.
      m.balls = [{ ...m.launch(x, 0, -1, 1, 'comet', 0, custom.includes('rally') ? 3 : 2.45) }]
      const [{ dx, dy }] = m.balls
      m.p[0].y = ((0.96 + x) * dy) / -dx
      run(m, 20, { to: Math.round(m.p[0].y * 1000), boost: false })
      expect(m.rally).toBe(1)
    }
  })
  it('lands where its marks say', () => {
    for (const custom of ['ball:60', 'ball:200']) for (const off of [-0.9, 0.3, 0.8]) {
      const m = empty(custom)
      m.balls = [m.launch(0.96, 0.1, -1, off, 'set', 0)]
      const { y } = m.trace(m.balls[0], true)
      m.p[0].y = y
      while (!m.rally) m.step({ to: Math.round(y * 1000), boost: false }, rest)
      expect(m.events.find((e) => e.type === 'hit')).toMatchObject({ y: expect.closeTo(y, 9) })
    }
  })
  it('gets faster in a rally by as much as was chosen', () => {
    const quick = (custom: string) => {
      const m = empty(custom)
      m.rally = 9
      m.balls = [shoot(-0.9, 0, -1, 0, 'set', 0)]
      run(m, 10)
      return m.balls[0].quick
    }
    expect(quick('rally:fast')).toBeGreaterThan(quick(''))
  })
  it('bends twice as much with Wild spin', () => {
    const bend = (custom: string) => empty(custom).launch(0, 0, 1, 0, 'curl', 1).bend
    expect(bend('spin:wild')).toBe(bend('') * 2)
  })
})

describe('power-ups', () => {
  const seen = (custom: string) => {
    const m = empty(custom)
    const kinds: MoteKind[] = []
    for (let i = 0; i < 60 * 120; i++) {
      const before = m.motes.length
      m.step(rest, rest)
      if (m.motes.length > before) kinds.push(m.motes.at(-1)!.kind)
    }
    return kinds
  }
  it('are of every kind, but none refills what never runs out', () => {
    expect(new Set(seen(''))).toEqual(new Set(['quicken', 'split', 'charge', 'lantern', 'well', 'veil']))
    expect(new Set(seen('stamina:off, boosts:0'))).toEqual(new Set(['quicken', 'split', 'lantern', 'well', 'veil']))
  })
  it('come half as often, twice as often or never', () => {
    /** How many come for every minute of play between two bots. */
    const rate = (custom: string) => {
      let [came, ticks] = [0, 0]
      for (let seed = 0; seed < 8; seed++) {
        const m = new Match(seed * 7919, { custom, target: 99 })
        const [a, b] = [new Bot(LEVELS[3], 0, seed), new Bot(LEVELS[2], 1, seed + 1)]
        while (m.tick < 60 * 90) {
          const before = m.motes
          const n = before.length
          m.step(a.think(m), b.think(m))
          if (m.wait <= 0) ticks++
          if (before.length > n) came++
        }
      }
      return (came / ticks) * 3600
    }
    const usual = rate('')
    expect(rate('powerups:half') / usual).toBeCloseTo(0.5, 0.8)
    expect(rate('powerups:double') / usual).toBeCloseTo(2, 0.4)
    expect(rate('powerups:off')).toBe(0)
  })
})

describe('the end', () => {
  it('comes at the chosen score', () => {
    const m = new Match(1, { custom: 'points:3' })
    for (let i = 0; i < 3; i++) lose(m, 1)
    expect([m.winner, m.score]).toEqual([0, [3, 0]])
  })
})

it('the match behind the screen goes on by the rules that are being set', () => {
  const m = new Match(1)
  const [a, b] = [new Bot(LEVELS[5], 0, 1), new Bot(LEVELS[4], 1, 2)]
  for (const custom of ['ball:200', 'ball:60, boosts:3', 'points:3, size:160', 'paddle:200, stamina:off', '']) {
    const { tick } = m
    const { t } = m.trace(m.balls[0])
    m.adjust(custom)
    expect([m.custom, m.tick, m.target]).toEqual([custom, tick, custom.startsWith('points') ? 3 : 7])
    if (custom === 'ball:200') expect(m.trace(m.balls[0]).t).toBeLessThan(t * 0.6)
    for (let i = 0; i < 300 && m.winner === null; i++) m.step(a.think(m), b.think(m))
  }
})

describe('bots of every level can play', () => {
  it.each(['ball:60', 'ball:200', 'paddle:70, ball:200', 'size:60, stamina:off, boosts:3'])('by %s', (custom) => {
    const hits = LEVELS.map((level, i) => {
      const m = new Match(i, { custom })
      const bots = [new Bot(level, 0, 1), new Bot(level, 1, 2)]
      let n = 0
      while (m.winner === null && m.tick < 60 * 1200) {
        m.step(bots[0].think(m), bots[1].think(m))
        n += m.events.splice(0).filter((e) => e.type === 'hit').length
      }
      return m.winner === null ? 0 : n / (m.score[0] + m.score[1])
    })
    for (const n of hits) expect(n).toBeGreaterThan(1)
  })
})

import { expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { TWISTS } from '../src/core/twists'
import { randoms, type MatchEvent } from '../src/core/sim'
import { Duel, type Ask, type DuelPacket } from '../src/net/duel'

/** Two people play each other over a connection that is late, uneven and loses packets. Times are in ticks. */
function play({ lag = 0, jitter = 0, loss = 0, late = 0, seed = 5, custom = '' }) {
  const rnd = randoms(seed)
  const sides = [false, true].map((flip, i) => ({ duel: new Duel(seed, flip, 3, 0, custom), bot: new Bot(LEVELS[3 + i], 0, seed + i), post: [] as { at: number; p: DuelPacket }[], events: [] as MatchEvent[], due: 0, stuck: 0, end: 0 }))
  for (let t = 0; t < 60 * 60 * 8; t++) {
    sides.forEach((s, i) => {
      if (i && t < late) return
      const inbox = s.post.filter((x) => x.at <= t)
      s.post = s.post.filter((x) => x.at > t)
      for (const { p } of inbox) s.duel.receive(p)
      s.due += s.duel.pace
      if (s.due >= 1) {
        s.due--
        if (s.duel.stuck) s.stuck++
        s.duel.step(s.bot.think(s.duel.shown()))
      }
      s.events.push(...s.duel.events())
      if (t % 2 === 0 && rnd() >= loss) sides[1 - i].post.push({ at: t + lag + Math.floor(rnd() * (jitter + 1)), p: JSON.parse(JSON.stringify(s.duel.packet())) })
      if (!s.end && s.duel.sure.winner !== null) s.end = t
    })
    if (sides.every((s) => s.end)) break
  }
  return sides
}
/** How often a player's shield stopped a ball. */
function shields({ tape }: Duel, who: 0 | 1) {
  const film = tape.start()
  for (const i of tape.inputs) film.step(...i)
  return count(film.events, 'shield', who)
}
const count = (events: MatchEvent[], type: string, who?: number) => events.filter((e) => e.type === type && (who === undefined || ('who' in e && e.who === who))).length

for (const [name, net] of Object.entries({
  'in the same room': { lag: 1 },
  'across an ocean': { lag: 6, jitter: 3 },
  'on a bad connection': { lag: 9, jitter: 8, loss: 0.25, late: 15 },
  'by custom rules': { lag: 6, jitter: 3, custom: 'points:3, ball:200, spin:wild, paddle:200, size:60, boosts:3, powerups:double' },
  'under every sky': { lag: 6, jitter: 3, custom: 'stars:twin, walls:off, meteors:on, gravity:low, net:drifts, powerups:double' },
  'behind shields, among everything that drifts': { lag: 9, jitter: 6, loss: 0.1, custom: 'rally:fast, zones:slow, twister:on, shields:on' },
  'in Chaos': { lag: 9, jitter: 6, loss: 0.1, custom: 'points:5, chaos:on' },
  ...Object.fromEntries(Object.values(TWISTS).map(({ name, custom }) => [`in ${name}`, { lag: 9, jitter: 6, loss: 0.1, custom }])),
}))
  it(`both players see the same match ${name}`, () => {
    for (const seed of [5, 6, 7]) {
      const [a, b] = play({ ...net, seed })
      expect(a.duel.sure.winner).not.toBeNull()
      expect(b.duel.sure.winner).toBe(1 - a.duel.sure.winner!)
      expect(b.duel.sure.score).toEqual([...a.duel.sure.score].reverse())
      expect(b.duel.sure.tick).toBe(a.duel.sure.tick)
      expect([a.duel.split, b.duel.split]).toEqual([false, false])
      for (const s of [a, b]) {
        // Every point is told exactly once, and never one that did not happen.
        expect([0, 1].map((who) => s.events.reduce((sum, e) => sum + (e.type === 'point' && e.who === who ? e.worth : 0), 0))).toEqual(s.duel.sure.score)
        expect(count(s.events, 'over')).toBe(1)
        // The rival's shield is heard as often as the rival hears it.
        expect(count(s.events, 'shield', 1)).toBe(shields(s.duel, 1))
        expect(s.stuck).toBeLessThan(5)
        const film = s.duel.tape.start()
        for (const i of s.duel.tape.inputs) film.step(...i)
        expect(film.score).toEqual(s.duel.sure.score)
      }
    }
  })

it('starts at the same moment for both after the countdown', () => {
  const [a, b] = [false, true].map((flip) => new Duel(1, flip, 3, 300))
  const still = { to: 0, boost: false }
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      a.step(still)
      b.step(still)
      b.receive(a.packet())
      a.receive(b.packet())
    }
  }
  run(299)
  expect([a.rest, b.rest, a.live.tick, b.live.tick]).toEqual([1, 1, 0, 0])
  run(61)
  expect([a.rest, b.rest, a.live.tick, b.live.tick]).toEqual([0, 0, 61, 61])
})

it('waits for a player who has gone quiet, and goes on when they are back', () => {
  const a = new Duel(1, false)
  const b = new Duel(1, true)
  const still = { to: 0, boost: false }
  for (let i = 0; i < 100; i++) a.step(still)
  expect(a.stuck).toBe(true)
  const at = a.live.tick
  expect(at).toBeLessThan(60)
  for (let i = 0; i < 30; i++) b.step(still)
  a.receive(b.packet())
  a.step(still)
  expect(a.live.tick).toBe(at + 1)
})

it.each([['seeds', new Duel(2, true)], ['rules', new Duel(1, true, 7, 0, 'size:60')]])('notices when the two games have different %s', (_, b) => {
  const a = new Duel(1, false)
  for (let i = 0; i < 600; i++) {
    a.step({ to: 300, boost: false })
    b.step({ to: -200, boost: false })
    const [p, q] = [a.packet(), b.packet()]
    a.receive(q)
    b.receive(p)
  }
  expect(a.split || b.split).toBe(true)
})

it('ignores packets that make no sense', () => {
  const a = new Duel(1, false)
  for (const p of [{}, { from: 0, inputs: [NaN], have: 0, lead: 0 }, { from: 0, inputs: ['1'], have: 0, lead: 0 }, { from: 9, inputs: [1], have: 0, lead: 0 }, { from: 0, inputs: [1], have: 1e9, lead: 0 }]) a.receive(p as never)
  a.step({ to: 0, boost: false })
  expect(a.live.tick).toBe(1)
  expect(a.packet().from).toBe(0)
})

/** Two players, a tenth of a second apart. `run` plays on while each asks for something. */
function friends() {
  const [a, b] = [new Duel(1, false), new Duel(1, true)]
  const post: [Duel, number, DuelPacket][] = []
  let t = 0
  const run = (seconds: number, askA: Ask = null, askB: Ask = null) => {
    for (const end = t + seconds * 60; t < end; t++) {
      for (; post.length && post[0][1] <= t; post.shift()) post[0][0].receive(post[0][2])
      a.step({ to: 300, boost: false }, askA)
      b.step({ to: -200, boost: false }, askB)
      post.push([b, t + 6, a.packet()], [a, t + 6, b.packet()])
    }
  }
  return { a, b, run }
}

it('pauses for both, then counts down', () => {
  const { a, b, run } = friends()
  run(2)
  run(1, 'pause')
  const at = a.live.tick
  expect(at).toBe(120)
  expect([a.holder, b.holder, b.live.tick]).toEqual([0, 1, at])
  // The second player still needs a moment when the first is done.
  run(1, 'pause', 'pause')
  run(5, null, 'pause')
  expect([a.holder, b.holder, a.live.tick, b.live.tick]).toEqual([1, 0, at, at])
  run(1.5)
  expect([a.holder, a.live.tick, b.live.tick]).toEqual([null, at, at])
  expect(a.rest).toBe(b.rest)
  expect(a.rest).toBeGreaterThan(60)
  expect(a.rest).toBeLessThan(120)
  run(5)
  expect(a.live.tick).toBe(b.live.tick)
  expect(a.live.tick).toBeGreaterThan(at + 100)
  expect(b.sure.score).toEqual([...a.sure.score].reverse())
  expect([a.split, b.split]).toEqual([false, false])
  // A replay goes straight on.
  expect(a.tape.inputs.length).toBe(a.sure.tick)
})

it('lets the other player end a pause, but only after 20 seconds', () => {
  const { a, b, run } = friends()
  run(2)
  run(19, 'pause', 'resume')
  expect([a.holder, b.holder]).toEqual([0, 1])
  // It takes a while until the first player's game stops asking, and that is not another pause.
  run(5, 'pause', 'resume')
  expect([a.holder, b.holder, a.rest, b.rest, a.pauses]).toEqual([null, null, 0, 0, 2])
  expect(a.live.tick).toBeGreaterThan(120)
  run(1)
  run(1, 'pause')
  expect([a.holder, b.holder]).toEqual([0, 1])
})

it('gives each player three pauses', () => {
  const { a, b, run } = friends()
  run(1)
  for (const left of [2, 1, 0]) {
    run(1, 'pause')
    expect([a.holder, a.pauses]).toEqual([0, left])
    // The next one may come during the countdown.
    run(1)
  }
  expect(a.canPause).toBe(false)
  run(1, 'pause', 'pause')
  expect([a.holder, b.holder, b.pauses]).toEqual([1, 0, 2])
})

it('ends a match that nobody comes back to', () => {
  const { a, b, run } = friends()
  run(2)
  run(59, 'pause')
  expect([a.late, b.late, a.endsIn]).toEqual([false, false, null])
  run(2, 'pause')
  expect([a.late, b.late]).toEqual([true, true])
  expect(a.endsIn! / 60).toBeCloseTo(59, 0)
  run(58, 'pause')
  expect([a.lapsed, b.lapsed]).toEqual([false, false])
  run(3, 'pause')
  expect([a.lapsed, b.lapsed, a.sure.winner, b.sure.winner]).toEqual([true, true, null, null])
})

it('gives a minute more to whoever asks, up to five in a match', () => {
  const { a, b, run } = friends()
  const tap = 1 / 60
  const left = () => [a, b].map((d) => Math.round(d.endsIn! / 60))
  run(2)
  run(70, 'pause')
  expect(left()).toEqual([50, 50])
  run(tap, 'stay')
  run(1, 'pause')
  run(tap, 'pause', 'stay')
  run(1, 'pause')
  expect(left()).toEqual([168, 168])
  for (let i = 0; i < 5; i++) {
    run(tap, 'stay')
    run(1, 'pause')
  }
  expect([a.canStay, b.canStay]).toEqual([false, false])
  const all = left()[0]
  expect(all).toBeCloseTo(283, -1)
  run(all - 40, 'pause')
  run(4)
  // The next pause has its own first minute, and then only what is left.
  run(61, 'pause')
  expect(left()[0]).toBeGreaterThan(36)
  expect(left()[0]).toBeLessThan(41)
  expect(a.canStay).toBe(false)
  run(41, 'pause')
  expect([a.lapsed, b.lapsed]).toEqual([true, true])
})

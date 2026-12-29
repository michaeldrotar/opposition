import { describe, expect, it, vi } from 'vitest'
import type { Sound } from '../src/audio/sound'
import { dayName, earns, eventOn, EVENTS } from '../src/core/calendar'
import type { Gfx } from '../src/gfx/gfx'
import { Fireworks } from '../src/play/fireworks'

const on = (time: string) => eventOn(Date.parse(time), null)?.id

describe('the calendar', () => {
  it('runs Midnight from December 31 to January 6 in UTC, every year', () => {
    expect(['2026-12-30T23:59:59Z', '2026-12-31T00:00:00Z', '2027-01-01T12:00:00Z', '2027-01-06T23:59:59Z', '2027-01-07T00:00:00Z', '2031-12-31T12:00:00Z', '2027-07-01T00:00:00Z'].map(on))
      .toEqual([undefined, 'midnight', 'midnight', 'midnight', undefined, 'midnight', undefined])
  })
  it.each([['perseids', '08-10', '08-16'], ['eclipse', '10-25', '10-31'], ['snow', '12-19', '12-26']])('runs %s from %s to %s in UTC, every year', (id, from, to) => {
    for (const year of [2027, 2030]) {
      const [first, last] = [Date.parse(`${year}-${from}T00:00:00Z`), Date.parse(`${year}-${to}T23:59:59Z`)]
      expect([first - 1, first, last, last + 1000].map((t) => eventOn(t, null)?.id)).toEqual([undefined, id, id, undefined])
    }
  })
  it('starts at the same moment in every time zone', () => {
    expect([on('2026-12-30T19:00:00-05:00'), on('2026-12-31T08:00:00+09:00')]).toEqual(['midnight', undefined])
  })
  it('can be asked for another day', () => {
    const [summer, newYear] = ['2027-07-01', '2027-01-01'].map((d) => Date.parse(d))
    expect([eventOn(summer, 'midnight')?.id, eventOn(newYear, 'none')]).toEqual(['midnight', undefined])
  })
  it('gives what an event offers for a match of it, and at Midnight for any match', () => {
    const [snow, midnight] = ['snow', 'midnight'].map((id) => EVENTS.find((e) => e.id === id)!)
    expect([earns(snow.rule!.custom, snow), earns(snow.rule!.custom, undefined), earns(undefined, snow), earns(undefined, midnight), earns('', undefined)])
      .toEqual(['aurora', 'aurora', undefined, 'firework', undefined])
  })
  it('names its days', () => expect([1231, 106].map(dayName)).toEqual(['December 31', 'January 6']))
})

/** How many shapes are drawn, and how far apart the outermost ones are. */
function seen(f: Fireworks) {
  const xs: number[] = []
  let shapes = 0
  const g = { line: (x: number) => { shapes++; xs.push(x) }, disc: (x: number) => { shapes++; xs.push(x) } }
  f.draw(g as unknown as Gfx, (x) => x, (_, y) => y)
  return { shapes, width: xs.length ? Math.max(...xs) - Math.min(...xs) : 0 }
}
function after(rally: number, hits = 1) {
  const f = new Fireworks()
  for (let i = 0; i < hits; i++) f.hit(-0.96, 0, rally)
  f.update(0.3)
  return f
}

describe('fireworks', () => {
  it('grow with the rally, up to a point', () => {
    const [first, middle, longest, longer] = [1, 8, 16, 200].map((rally) => seen(after(rally)).width)
    expect(middle).toBeGreaterThan(first * 1.5)
    expect(longest).toBeGreaterThan(middle)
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
    calm.hit(-0.96, 0, 10)
    calm.update(0.1)
    const early = seen(calm)
    calm.update(0.5)
    expect(seen(calm)).toEqual(early)
    expect(early.shapes).toBeGreaterThan(0)
  })
  it('burn out, and never pile up', () => {
    const many = after(200, 50)
    expect(seen(many).shapes).toBeLessThan(400)
    many.update(2)
    expect(seen(many).shapes).toBe(0)
  })
})

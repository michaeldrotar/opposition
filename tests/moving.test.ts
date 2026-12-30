import { beforeEach, expect, test, vi } from 'vitest'

let frames: ((now: number) => void)[] = []
beforeEach(() => {
  vi.resetModules()
  frames = []
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }))
  vi.stubGlobal('requestAnimationFrame', (f: (now: number) => void) => frames.push(f))
  vi.stubGlobal('cancelAnimationFrame', () => { frames = [] })
})

/** What a second looks like on a screen with that many frames. */
async function drawn(rate: number) {
  const { film } = await import('../src/site/moving')
  const steps: number[] = []
  const go = film((_, dt) => steps.push(dt))
  go(true)
  const start = performance.now()
  for (let i = 1; i <= rate; i++) for (const f of frames.splice(0)) f(start + (i * 1000) / rate)
  go(false)
  expect(frames).toEqual([])
  return { frames: steps.length, secs: steps.reduce((a, b) => a + b, 0) }
}

test.each([[60, 60], [120, 60], [144, 72], [30, 30]])('a screen with %i frames a second shows %i, at the same speed', async (rate, frames) => {
  const shown = await drawn(rate)
  expect(shown.frames).toBe(frames)
  expect(shown.secs).toBeCloseTo(1)
})

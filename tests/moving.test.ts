import { beforeEach, expect, test, vi } from 'vitest'

let frames: ((now: number) => void)[] = []
beforeEach(() => {
  vi.resetModules()
  frames = []
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }))
  vi.stubGlobal('requestAnimationFrame', (f: (now: number) => void) => frames.push(f))
})

/** What a second looks like on a screen with that many frames. */
async function drawn(rate: number) {
  const { film } = await import('../src/site/moving')
  const steps: number[] = []
  const go = film((_, dt) => steps.push(dt))
  go(true)
  const start = performance.now()
  const show = (i: number) => { for (const f of frames.splice(0)) f(start + (i * 1000) / rate) }
  for (let i = 1; i <= rate; i++) show(i)
  const shown = { frames: steps.length, secs: steps.reduce((a, b) => a + b, 0) }
  go(false)
  for (let i = 1; i <= rate; i++) show(rate + i)
  expect(steps.length).toBe(shown.frames)
  expect(frames).toEqual([])
  return shown
}

test.each([[60, 60], [120, 60], [144, 72], [30, 30]])('a screen with %i frames a second shows %i, at the same speed', async (rate, frames) => {
  const shown = await drawn(rate)
  expect(shown.frames).toBe(frames)
  expect(shown.secs).toBeCloseTo(1, 1)
})

import { expect, it } from 'vitest'
import { deviceOf, due, keepDevice } from '../src/play/device'

it('keeps what is set on a device, and starts with everything off', () => {
  const all = new Map<string, string>()
  const box = { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v) } as Storage
  expect(deviceOf(box)).toEqual({ limit: false, heard: false })
  keepDevice(box, { limit: true, heard: true })
  expect(deviceOf(box)).toEqual({ limit: true, heard: true })
  for (const key of all.keys()) all.set(key, 'broken')
  expect(deviceOf(box)).toEqual({ limit: false, heard: false })
})

it.each([60, 120, 240])('draws about 30 frames a second on a screen that shows %i', (rate) => {
  let drawn = -Infinity
  let frames = 0
  for (let i = 0; i < rate * 10; i++) {
    // No two frames are exactly as long.
    const now = (i * 1000) / rate + Math.sin(i * 7)
    if (!due(now, drawn)) continue
    drawn = now
    frames++
  }
  expect(Math.round(frames / 10)).toBeGreaterThanOrEqual(29)
  expect(Math.round(frames / 10)).toBeLessThanOrEqual(31)
})

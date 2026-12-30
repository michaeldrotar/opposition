import { expect, it } from 'vitest'
import { deviceOf, keepDevice } from '../src/play/device'

it('keeps what is set on a device, and starts with everything off', () => {
  const all = new Map<string, string>()
  const box = { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v) } as Storage
  expect(deviceOf(box)).toEqual({ limit: false, heard: false })
  keepDevice(box, { limit: true, heard: true })
  expect(deviceOf(box)).toEqual({ limit: true, heard: true })
  for (const key of all.keys()) all.set(key, 'broken')
  expect(deviceOf(box)).toEqual({ limit: false, heard: false })
})

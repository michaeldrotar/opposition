import { expect, it } from 'vitest'
import { blank } from '../src/core/saved'
import { deviceOf, keepDevice } from '../src/play/device'

const box = (had: Record<string, string> = {}) => {
  const all = new Map(Object.entries(had))
  return { all, getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v) } as unknown as Storage & { all: typeof all }
}
const usual = { sound: true, followMouse: true, stopOnLift: false, burstLeft: false, rumble: true, limit: false, heard: false }

it('keeps what is set on a device', () => {
  const it = box()
  expect(deviceOf(it)).toEqual(usual)
  const set = { ...usual, sound: false, stopOnLift: true, limit: true }
  keepDevice(it, set)
  expect(deviceOf(it)).toEqual(set)
  for (const key of it.all.keys()) it.all.set(key, 'broken')
  expect(deviceOf(it)).toEqual(usual)
})
it('goes on with the settings from when they were in the save, of a guest or of whoever is signed in', () => {
  const save = { ...blank(), sound: false, burstLeft: true, rumble: 'strong' }
  const was = { ...usual, sound: false, burstLeft: true }
  expect(deviceOf(box({ opposition: JSON.stringify(save) }))).toEqual(was)
  const signedIn = box({ 'opposition-player': 'ada', 'opposition:ada': JSON.stringify({ saved: save, base: blank(), queue: [] }), 'opposition-device': '{"limit":true,"heard":false}' })
  expect(deviceOf(signedIn)).toEqual({ ...was, limit: true })
  // Once it has kept them, no save and no older version changes them.
  keepDevice(signedIn, deviceOf(signedIn))
  signedIn.setItem('opposition:ada', JSON.stringify({ saved: { ...save, sound: true } }))
  signedIn.setItem('opposition-player', 'bo')
  signedIn.setItem('opposition-device', '{"limit":false,"heard":true}')
  expect(deviceOf(signedIn)).toEqual({ ...was, limit: true })
})

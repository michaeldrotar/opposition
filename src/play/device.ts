import { SETTINGS, settingsOf } from '../core/saved'

/** What a player has set for this device alone. An account never hears of it. */
export const DEVICE = 'opposition-settings'
/** Where a version from before that kept the last two, without the rest. */
const BEFORE = 'opposition-device'
const usual = {
  ...SETTINGS,
  /** Draw fewer frames while the player uses another window. */
  limit: false,
  /** Keep the sound on meanwhile. */
  heard: false,
}
export type Device = typeof usual

/** The first five used to be in the save of whoever played here last, and a device that has kept nothing else goes on with those. */
export function deviceOf(box: Pick<Storage, 'getItem'>): Device {
  const kept = (key: string) => { try { return JSON.parse(box.getItem(key) ?? '{}') } catch { return {} } }
  const who = box.getItem('opposition-player')
  const save = kept(who ? `opposition:${who}` : 'opposition')
  return { ...usual, ...settingsOf(save?.saved ?? save), ...kept(BEFORE), ...kept(DEVICE) }
}
/** What is set `here`, and for the rest what was set `there`. */
export const bothOf = (here: Device, there: Device): Device => ({ ...there, ...Object.fromEntries(Object.entries(here).filter(([key, value]) => value !== usual[key as keyof Device])) })
export function keepDevice(box: Storage, device: Device) {
  try { box.setItem(DEVICE, JSON.stringify(device)) } catch { /* A private window forgets, or it is full. */ }
}

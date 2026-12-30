/** What a player has set for this device alone. An account never hears of it. */
const KEY = 'opposition-device'
const usual = {
  /** Draw fewer frames while the player uses another window. */
  limit: false,
  /** Keep the sound on meanwhile. */
  heard: false,
}
export type Device = typeof usual

export function deviceOf(box: Storage): Device {
  try {
    return { ...usual, ...JSON.parse(box.getItem(KEY) ?? '{}') }
  } catch {
    return { ...usual }
  }
}
export function keepDevice(box: Storage, device: Device) {
  try { box.setItem(KEY, JSON.stringify(device)) } catch { /* A private window forgets, or it is full. */ }
}

/** Whether to draw again, for 30 frames a second. A frame can come a little early. */
export const due = (now: number, drawn: number) => now - drawn > 1000 / 30 - 4

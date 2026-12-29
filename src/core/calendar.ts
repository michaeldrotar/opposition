import { now as clock } from './now'

/** What an event gives to whoever finishes a match while it runs, to keep. */
export const COSMETICS = {
  firework: { name: 'Firework score burst', about: 'Fireworks go off when you score.' },
}
export type Cosmetic = keyof typeof COSMETICS

/** Days are written as month × 100 + day. An event starts and ends with its days in UTC, for everybody at once. */
export interface SeasonalEvent { id: string; name: string; season: string; from: number; to: number; about: string; cosmetic: Cosmetic }
/** They come back every year. */
export const EVENTS: SeasonalEvent[] = [
  { id: 'midnight', name: 'Midnight', season: 'New Year', from: 1231, to: 106, about: 'Every hit sets off a firework, bigger as the rally grows.', cosmetic: 'firework' },
]

/** Off the live site, `?event=midnight` turns an event on, and `?event=none` turns them all off. */
const asked = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('event') : null

/** The event that is on, if any. */
export function eventOn(time = clock(), wanted = asked): SeasonalEvent | undefined {
  if (wanted) return EVENTS.find((e) => e.id === wanted)
  const day = new Date(time)
  const now = (day.getUTCMonth() + 1) * 100 + day.getUTCDate()
  return EVENTS.find(({ from, to }) => (from <= to ? now >= from && now <= to : now >= from || now <= to))
}

/** Such as January 6. */
export const dayName = (day: number) => new Date(Date.UTC(2000, Math.floor(day / 100) - 1, day % 100)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })

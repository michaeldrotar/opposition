import type { Rule } from './daily'
import { now as clock } from './now'
import { TWISTS } from './twists'

/** What an event gives to whoever finishes a match while it runs, to keep. */
export const COSMETICS = {
  firework: { name: 'Firework score burst', about: 'Fireworks go off when you score.' },
  corona: { name: 'Corona paddle', about: 'Your paddle burns like the edge of an eclipse.' },
  aurora: { name: 'Aurora trail', about: 'Your shots leave northern lights behind them.' },
  meteor: { name: 'Meteor ball', about: 'Your shots glow and throw sparks.' },
}
export type Cosmetic = keyof typeof COSMETICS

/** Days are written as month × 100 + day. An event starts and ends with its days in UTC, for everybody at once. One with a `rule` is a game of its own, and the others are part of every match. */
export interface SeasonalEvent { id: string; name: string; season: string; from: number; to: number; about: string; cosmetic: Cosmetic; rule?: Rule }
/** They come back every year. */
const twist = (id: keyof typeof TWISTS) => ({ id, name: TWISTS[id].name, about: TWISTS[id].about, rule: TWISTS[id] })
export const EVENTS: SeasonalEvent[] = [
  { ...twist('perseids'), season: 'Mid-August', from: 810, to: 816, cosmetic: 'meteor' },
  { ...twist('eclipse'), season: 'Halloween', from: 1025, to: 1031, cosmetic: 'corona' },
  { ...twist('snow'), season: 'Christmas', from: 1219, to: 1226, cosmetic: 'aurora' },
  { id: 'midnight', name: 'Midnight', season: 'New Year', from: 1231, to: 106, about: 'Every hit sets off a firework, bigger as the rally grows.', cosmetic: 'firework' },
]

/** Off the live site, `?event=eclipse` turns an event on, and `?event=none` turns them all off. */
const asked = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('event') : null

/** The event that is on, if any. */
export function eventOn(time = clock(), wanted = asked): SeasonalEvent | undefined {
  if (wanted) return EVENTS.find((e) => e.id === wanted)
  const day = new Date(time)
  const now = (day.getUTCMonth() + 1) * 100 + day.getUTCDate()
  return EVENTS.find(({ from, to }) => (from <= to ? now >= from && now <= to : now >= from || now <= to))
}

/** What finishing a match earns. `custom`: the rules of the event that it was a match of, which may have ended since. */
export const earns = (custom?: string, on = eventOn()): Cosmetic | undefined => (custom ? EVENTS.find((e) => e.rule?.custom === custom) : on?.rule ? undefined : on)?.cosmetic

/** Such as January 6. */
export const dayName = (day: number) => new Date(Date.UTC(2000, Math.floor(day / 100) - 1, day % 100)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })

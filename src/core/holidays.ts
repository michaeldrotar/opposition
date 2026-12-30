import { TWISTS } from './twists'
import type { Rule } from './weekly'

/** What finishing a match of a holiday gives, to keep. */
export const COSMETICS = {
  firework: { name: 'Firework score burst', about: 'Fireworks go off when you score.' },
  corona: { name: 'Corona paddle', about: 'Your paddle burns like the edge of an eclipse.' },
  aurora: { name: 'Aurora trail', about: 'Your shots leave northern lights behind them.' },
  meteor: { name: 'Meteor ball', about: 'Your shots glow and throw sparks.' },
  rose: { name: 'Rose touch', about: 'A rose of light opens where you hit the ball.' },
  leaves: { name: 'Autumn gust', about: 'Leaves whirl up behind your paddle when you boost.' },
  starling: { name: 'Starling companion', about: 'A little star with wings follows your paddle, and dances when you score.' },
  rainbow: { name: 'Rainbow bounce', about: 'A rainbow springs up where your shots touch a wall.' },
}
export type Cosmetic = keyof typeof COSMETICS

/** `id` is the holiday’s in the schedule that all Stay Put Games share, and is counted. `color` is for text and borders that belong to it. */
export interface Holiday extends Rule { id: string; season: string; greeting: string; cosmetic: Cosmetic; color: string }

/** The holidays that this game takes part in. Whatever else is in the schedule is left out. */
export const HOLIDAYS: Holiday[] = [
  { ...TWISTS.perseids, id: 'perseids', season: 'Perseids', greeting: 'The sky is falling', cosmetic: 'meteor', color: '#cbbcff' },
  { ...TWISTS.eclipse, id: 'halloween', season: 'Halloween', greeting: 'Happy Halloween', cosmetic: 'corona', color: '#ffab5e' },
  { ...TWISTS.harvest, id: 'thanksgiving', season: 'Thanksgiving', greeting: 'Happy Thanksgiving', cosmetic: 'leaves', color: '#f0dca4' },
  { ...TWISTS.snow, id: 'christmas', season: 'Christmas', greeting: 'Merry Christmas', cosmetic: 'aurora', color: '#7ff0d2' },
  { ...TWISTS.midnight, id: 'new-year', season: 'New Year', greeting: 'Happy New Year', cosmetic: 'firework', color: '#ffd46b' },
  { ...TWISTS.double, id: 'valentines', season: 'Valentine’s Day', greeting: 'Happy Valentine’s Day', cosmetic: 'rose', color: '#ff9db4' },
  { ...TWISTS.moonbow, id: 'st-patricks', season: 'St. Patrick’s Day', greeting: 'Happy St. Patrick’s Day', cosmetic: 'rainbow', color: '#8ce88a' },
  { ...TWISTS.starlings, id: 'easter', season: 'Easter', greeting: 'Happy Easter', cosmetic: 'starling', color: '#8fe6ee' },
]
/** The holiday whose match has these rules. */
export const holidayOf = (custom?: string) => HOLIDAYS.find((holiday) => holiday.custom === custom)
/** Such as `Eclipse, Halloween`. */
export const titleOf = ({ name, season }: Holiday) => (name === season ? name : `${name}, ${season}`)

/** A holiday in the schedule. It is on from `starts` until `ends`, in ms, and `day` is the day itself, such as `2027-10-31`. */
export interface Dated { id: string; name: string; day: string; starts: number; ends: number }
export type Event = Holiday & Pick<Dated, 'day' | 'starts' | 'ends'>

/** Those that this game takes part in. */
export const eventsOf = (schedule: Dated[]): Event[] =>
  schedule.flatMap(({ id, day, starts, ends }) => HOLIDAYS.filter((holiday) => holiday.id === id).map((holiday) => ({ ...holiday, day, starts, ends })))
/** Those that are on at that moment, the one whose day is nearest first. */
export function onAt(events: Event[], time: number) {
  const far = ({ day }: Event) => Math.abs(Date.parse(`${day}T12:00Z`) - time)
  return events.filter(({ starts, ends }) => starts <= time && time < ends).sort((a, b) => far(a) - far(b))
}
/** The same, with the next time that this holiday comes on already. */
export function early(events: Event[], id: string, time: number) {
  const next = events.filter((event) => event.id === id).sort((a, b) => a.starts - b.starts)[0]
  return events.map((event) => (event === next ? { ...event, starts: Math.min(event.starts, time) } : event))
}
/** The two different holidays whose days are the fewest apart, the earlier one first. */
export function closest(events: Event[]): [Event, Event] | undefined {
  const days = events.toSorted((a, b) => a.day.localeCompare(b.day))
  const pairs = days.slice(1).map((event, i): [Event, Event] => [days[i], event]).filter(([a, b]) => a.id !== b.id)
  const apart = ([a, b]: [Event, Event]) => Date.parse(b.day) - Date.parse(a.day)
  return pairs.sort((a, b) => apart(a) - apart(b))[0]
}
/** How long it is until then, such as `3 days` or `5 hours`. */
export function daysTo(then: number, time: number) {
  const hours = Math.max(1, Math.ceil((then - time) / 3_600_000))
  const [n, what] = hours > 24 ? [Math.ceil(hours / 24), 'day'] : [hours, 'hour']
  return `${n} ${what}${n === 1 ? '' : 's'}`
}
/** The end of the last day that belongs to it from morning to midnight where the player is. */
export const lastMoment = ({ ends }: Event) => new Date(ends).setHours(0, 0, 0, 0) - 1
/** That day. */
export const lastDay = (event: Event) => new Date(lastMoment(event)).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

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
  { ...TWISTS.starlings, id: 'easter', season: 'Easter', greeting: 'Happy Easter', cosmetic: 'starling', color: '#8fe6ee' },
]
/** The holiday whose match has these rules. */
export const holidayOf = (custom?: string) => HOLIDAYS.find((holiday) => holiday.custom === custom)
/** Such as `Eclipse, Halloween`. */
export const titleOf = ({ name, season }: Holiday) => (name === season ? name : `${name}, ${season}`)

/** A holiday in the schedule. It is on from `starts` until `ends`, in ms, and `day` is the day itself, such as `2027-10-31`. */
export interface Dated { id: string; name: string; day: string; starts: number; ends: number }
export type Event = Holiday & Pick<Dated, 'day' | 'starts' | 'ends'>

const DAY = 86_400_000
/** Those that this game takes part in. */
export const eventsOf = (schedule: Dated[]): Event[] =>
  schedule.flatMap(({ id, day, starts, ends }) => HOLIDAYS.filter((holiday) => holiday.id === id).map((holiday) => ({ ...holiday, day, starts, ends })))
/** Those that are on at that moment, the one whose day is nearest first. */
export function onAt(events: Event[], time: number) {
  const far = ({ day }: Event) => Math.abs(Date.parse(`${day}T12:00Z`) - time)
  return events.filter(({ starts, ends }) => starts <= time && time < ends).sort((a, b) => far(a) - far(b))
}
/** The next one, if it starts within a week. */
export const soonAt = (events: Event[], time: number) =>
  events.filter(({ starts }) => time < starts && starts <= time + 7 * DAY).sort((a, b) => a.starts - b.starts)[0] as Event | undefined
/** How long it is until then, such as `3 days` or `5 hours`. */
export function daysTo(then: number, time: number) {
  const hours = Math.max(1, Math.ceil((then - time) / 3_600_000))
  const [n, what] = hours > 24 ? [Math.ceil(hours / 24), 'day'] : [hours, 'hour']
  return `${n} ${what}${n === 1 ? '' : 's'}`
}
const date = (time: number | Date) => new Date(time).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
/** The day on which it starts where the player is. */
export const firstDay = ({ starts }: Event) => date(starts)
/** The last day that belongs to it from morning to midnight where the player is. */
export const lastDay = ({ ends }: Event) => date(new Date(ends).setHours(0, 0, 0, 0) - 1)

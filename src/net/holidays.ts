import { eventsOf, onAt, soonAt, type Dated, type Event } from '../core/holidays'
import { fromStudio, mayDevelop } from './studio'

/** The schedule that all Stay Put Games share, where an admin can change it: https://github.com/michaeldrotar/stay-put-games#holidays. `schedule` gives the usual one, without those changes, at any moment. */
interface Schedule { holidays(): Promise<Dated[]>; schedule(changes: object, time: number): Dated[] }

let events: Event[] = []
/** How far ahead of the clock the date is that an admin looks at. */
let ahead = 0
export const now = () => Date.now() + ahead
/** Nothing until the schedule is there, and nothing if it can’t be loaded. */
export const holidaysOn = () => onAt(events, now())
export const holidaySoon = () => soonAt(events, now())

/** With `?on=2027-10-31` in the address, it is noon on that day, for admins and on local copies. Links to other pages of the game keep it. */
async function travel() {
  const day = new URLSearchParams(location.search).get('on') ?? ''
  const noon = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T12:00Z`) : NaN
  if (Number.isNaN(noon) || !(await mayDevelop())) return
  ahead = noon - Date.now()
  const keep = ({ target }: MouseEvent) => {
    const link = target instanceof Element ? target.closest('a') : null
    if (link?.origin !== location.origin) return
    const to = new URL(link.href)
    to.searchParams.set('on', day)
    link.href = to.href
  }
  for (const type of ['click', 'auxclick'] as const) addEventListener(type, keep, true)
}

/** Load the schedule and call `on`, then again whenever a holiday starts or ends, and every hour. */
export async function followHolidays(on: () => void) {
  await travel()
  try {
    const { holidays, schedule } = await fromStudio<Schedule>('holidays/holidays.js')
    events = eventsOf(ahead ? schedule({}, now()) : await holidays())
  } catch { return }
  const mark = () => [Math.floor(now() / 3_600_000), ...[...holidaysOn(), holidaySoon()].map((event) => event?.id)].join()
  let marked = mark()
  on()
  setInterval(() => { if (marked !== (marked = mark())) on() }, 1000)
}

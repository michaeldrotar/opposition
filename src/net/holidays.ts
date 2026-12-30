import { early, eventsOf, onAt, type Dated, type Event } from '../core/holidays'
import { fromStudio, mayDevelop } from './studio'

/** The holidays that are on at a moment or start within a year of it, from the schedule that all Stay Put Games share: https://github.com/michaeldrotar/stay-put-games#holidays. Fails if that can’t be loaded. */
export const scheduleFrom = async (time: number) => eventsOf(await (await fromStudio<{ holidays(now: number): Promise<Dated[]> }>('holidays/holidays.js')).holidays(time))

let events: Event[] = []
/** How far ahead of the clock the date is that an admin looks at. */
let ahead = 0
/** What else is on then, whatever the schedule says. */
let also = ''
export const now = () => Date.now() + ahead
/** Nothing until the schedule is there, and nothing if it can’t be loaded. */
export const holidaysOn = () => onAt(events, now())

/** With `?on=2027-10-31` in the address, it is noon on that day, for admins and on local copies. `also=new-year` has that one on too. Links to other pages of the game keep all this, and the `dev` that leaves an admin out of the counts. */
async function travel() {
  const asked = new URLSearchParams(location.search)
  const day = asked.get('on') ?? ''
  const noon = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T12:00Z`) : NaN
  if (Number.isNaN(noon) || !(await mayDevelop())) return
  ahead = noon - Date.now()
  also = asked.get('also') ?? ''
  const keep = ({ target }: MouseEvent) => {
    const link = target instanceof Element ? target.closest('a') : null
    if (link?.origin !== location.origin) return
    const to = new URL(link.href)
    for (const name of ['on', 'also', 'dev']) if (asked.has(name)) to.searchParams.set(name, asked.get(name)!)
    link.href = to.href
  }
  for (const type of ['click', 'auxclick'] as const) addEventListener(type, keep, true)
}

/** Load the schedule and call `on`, then again whenever a holiday starts or ends, and every hour. */
export async function followHolidays(on: () => void) {
  await travel()
  try {
    events = early(await scheduleFrom(now()), also, now())
  } catch { return }
  const mark = () => [Math.floor(now() / 3_600_000), ...holidaysOn().map(({ id }) => id)].join()
  let marked = mark()
  on()
  setInterval(() => { if (marked !== (marked = mark())) on() }, 1000)
}

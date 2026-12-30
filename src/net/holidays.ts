import { early, eventsOf, onAt, type Dated, type Event } from '../core/holidays'
import { fromStudio, mayDevelop } from './studio'

/** The holidays that are on at a moment or start within a year of it, from the schedule that all Stay Put Games share: https://github.com/michaeldrotar/stay-put-games#holidays. Fails if that can’t be loaded. */
export const scheduleFrom = async (time: number) => eventsOf(await (await fromStudio<{ holidays(now: number): Promise<Dated[]> }>('holidays/holidays.js')).holidays(time))

/** What this browser last heard of the schedule, so that a holiday is there at once. index.html reads it too. */
const KEPT = 'opposition-holidays'
/** How long after the page was opened a holiday may still take its place, in ms. index.html waits as long. Later on, nothing jumps any more. */
export const PATIENCE = 2500
const YEAR = 365 * 86_400_000
const kept = (() => {
  try {
    const { until, events } = JSON.parse(localStorage.getItem(KEPT)!)
    if (Date.now() < until && !new URLSearchParams(location.search).has('on')) return eventsOf(events)
  } catch { /* It has heard nothing yet, or a private window forgets. */ }
})()
let events = kept ?? []
let pending = !kept && performance.now() < PATIENCE
/** Whether it isn’t known yet if a holiday is on, but may be in a moment. */
export const holidaysPending = () => pending
/** How far ahead of the clock the date is that an admin looks at. */
let ahead = 0
/** What else is on then, whatever the schedule says. */
let also = ''
export const now = () => Date.now() + ahead
/** Nothing until the schedule is there. If it can’t be loaded, those that this browser has heard of. */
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

/** Call `on` with what this browser remembers, again once the schedule is there or takes too long, and whenever a holiday starts or ends, and every hour. `sure`: the schedule has answered, or can’t. */
export async function followHolidays(on: (sure: boolean) => void) {
  if (!pending) on(false)
  const settle = () => { if (pending) { pending = false; on(false) } }
  setTimeout(settle, PATIENCE - performance.now())
  await travel()
  let found = events
  try {
    found = early(await scheduleFrom(now()), also, now())
    if (!ahead) localStorage.setItem(KEPT, JSON.stringify({ until: Date.now() + YEAR, events: found.map(({ id, day, starts, ends }) => ({ id, day, starts, ends })) }))
  } catch { /* It can’t be reached, or a private window forgets. */ }
  const asked = new URLSearchParams(location.search)
  if (performance.now() < PATIENCE || holidaysOn().length || asked.has('on') || asked.has('holiday')) events = found
  pending = false
  on(true)
  const mark = () => [Math.floor(now() / 3_600_000), ...onAt(found, now()).map(({ id }) => id)].join()
  let marked = mark()
  setInterval(() => {
    if (marked === (marked = mark())) return
    events = found
    on(true)
  }, 1000)
}

import { early, eventsOf, onAt, type Dated, type Event } from '../core/holidays'
import { fromStudio, mayDevelop } from './studio'
import { waitAfter } from './waits'

/** The holidays that are on at a moment or start within a year of it, from the schedule that all Stay Put Games share: https://github.com/michaeldrotar/stay-put-games#holidays. Fails if that can’t be loaded, which the schedule itself says with an empty list. */
export async function scheduleFrom(time: number) {
  const all = await (await fromStudio<{ holidays(now: number): Promise<Dated[]> }>('holidays/holidays.js')).holidays(time)
  if (!all.length) throw new Error('There is no schedule')
  return eventsOf(all)
}

/** What this browser last heard of the schedule. It never shows a holiday, and only says whether one is worth waiting for. index.html reads it too. */
const KEPT = 'opposition-holidays'
/** How long after the page was opened a holiday may still take its place, in ms. index.html waits as long. Later on, nothing jumps any more. */
export const PATIENCE = 2500
const YEAR = 365 * 86_400_000
const asked = new URLSearchParams(globalThis.location?.search)
function likely() {
  if (asked.has('on')) return true
  try {
    const { until, events } = JSON.parse(localStorage.getItem(KEPT)!)
    return Date.now() >= until || onAt(eventsOf(events), Date.now()).length > 0
  } catch {
    return true // It has heard nothing yet, or a private window forgets.
  }
}
/** The holidays that the screens go by, and what the schedule has said since. Both are empty until it has answered on this visit, and stay until the page is closed. */
let events: Event[] = []
let heard: Event[] = []
let pending = navigator.onLine !== false && performance.now() < PATIENCE && likely()
/** Whether it isn’t known yet if a holiday is on, but may be in a moment. */
export const holidaysPending = () => pending
/** How far ahead of the clock the date is that an admin looks at. */
let ahead = 0
/** What else is on then, whatever the schedule says. */
let also = ''
export const now = () => Date.now() + ahead
/** Nothing until the schedule has answered. */
export const holidaysOn = () => onAt(events, now())
/** Show what has been heard in the meantime, when a screen opens and nothing can jump. */
export const catchUp = () => { events = heard }

/** With `?on=2027-10-31` in the address, it is noon on that day, for admins and on local copies. `also=new-year` has that one on too. Links to other pages of the game keep all this, and the `dev` that leaves an admin out of the counts. */
async function travel() {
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

/** Call `on` once it is known that no holiday is worth waiting for, once the schedule is there or takes too long, and whenever a holiday starts or ends, and every hour. `sure`: the schedule has answered, or can’t. If it can’t, it is asked again later, and as soon as the browser is online. */
export async function followHolidays(on: (sure: boolean) => void) {
  if (!pending) on(false)
  const settle = () => { if (pending) { pending = false; on(false) } }
  setTimeout(settle, PATIENCE - performance.now())
  await travel()
  const mark = () => [Math.floor(now() / 3_600_000), ...onAt(heard, now()).map(({ id }) => id)].join()
  let marked = ''
  let failed = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const ask = async () => {
    clearTimeout(timer)
    timer = undefined
    try {
      heard = early(await scheduleFrom(now()), also, now())
    } catch {
      timer = setTimeout(() => void ask(), waitAfter(failed++))
      pending = false
      return on(true)
    }
    if (!ahead) try { localStorage.setItem(KEPT, JSON.stringify({ until: Date.now() + YEAR, events: heard.map(({ id, day, starts, ends }) => ({ id, day, starts, ends })) })) } catch { /* A private window forgets. */ }
    if (!failed && (performance.now() < PATIENCE || asked.has('on') || asked.has('holiday'))) catchUp()
    pending = false
    marked = mark()
    on(true)
    setInterval(() => {
      if (marked === (marked = mark())) return
      catchUp()
      on(true)
    }, 1000)
  }
  // Without a timer it is being asked, or has answered.
  addEventListener('online', () => { if (timer) void ask() })
  await ask()
}

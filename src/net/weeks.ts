import { PAST, playable, WEEK, weekAt, type Week } from '../core/weekly'

/** The weekly challenges as the database has recorded them. The browser keeps them, so that they can be played against AIs without a connection. */
const KEPT = 'opposition-weeks'
let weeks: Week[] = (() => {
  try { return JSON.parse(localStorage.getItem(KEPT) ?? '[]') } catch { return [] }
})()
/** When this week began, by the database's clock. This player's may be wrong. */
let sure = 0
/** The database can’t be reached. */
export let away = false

/** Nothing if it isn’t known: the browser has never heard of it, or it is just being picked. */
export const thisWeek = () => weeks.slice(0, 1).find(({ began }) => began === sure || Date.now() < began + WEEK)
/** The newest first. */
export const pastWeeks = () => {
  const now = thisWeek()
  const first = (now?.began ?? weekAt(Date.now())) - PAST * WEEK
  return weeks.filter((week) => week !== now && week.began >= first)
}
/** The last week with these rules. */
export const weekBy = (custom: string) => [thisWeek(), ...pastWeeks()].find((week) => week?.custom === custom && playable(week))
/** Whether these are the rules of a week that is over. */
export const isPast = (custom: string) => { const week = weekBy(custom); return !!week && week !== thisWeek() }
/** The day on which a week began, for addresses. */
export const dayOf = ({ began }: Week) => new Date(began).toISOString().slice(0, 10)

/** Such as `Jan 11 – 17` or `Dec 28 – Jan 3`, from its Monday to its Sunday. */
export function datesOf({ began }: Week) {
  const [from, to] = [began, began + 6 * 86_400_000].map((time) => new Date(time).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }))
  const [month, day] = to.split(' ')
  return `${from} – ${from.startsWith(month) ? day : to}`
}

/** Keep up with the weeks, and call `on` when one of them changes, when this one ends, and every hour. */
export async function followWeeks(on: () => void) {
  const mark = () => [Math.floor(Date.now() / 3_600_000), thisWeek()?.began].join()
  let marked = mark()
  let ask = () => {}
  setInterval(() => {
    if (marked === (marked = mark())) return
    ask()
    on()
  }, 1000)
  const lobby = await import('./lobby').catch(() => null)
  if (!lobby?.canMeet) {
    away = true
    return on()
  }
  let asked = 0
  // The database picks a week’s challenge on time. This only makes sure of it.
  ask = () => {
    const began = weekAt(Date.now())
    if (weeks[0]?.began >= began || asked === began) return
    asked = began
    sure = 0
    lobby.beginWeek().then((week) => { sure = week; on() }, () => {})
  }
  lobby.followWeeks((found) => {
    away = !found
    if (found) {
      weeks = found
      try { localStorage.setItem(KEPT, JSON.stringify(weeks)) } catch { /* A private window forgets. */ }
      ask()
    }
    on()
  })
}

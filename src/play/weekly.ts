import { changesOf, readOptions } from '../core/custom'
import { WEEK, type Rule, type Week } from '../core/weekly'
import { away, datesOf, pastWeeks, thisWeek } from '../net/weeks'
import { opponents } from './opponents'
import { icons } from './tags'

/** What a rule says on this screen. */
export const about = (rule?: Rule) => (!rule ? '' : rule.tall && innerHeight > innerWidth ? rule.tall : rule.about)

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'} left`
const left = ({ began }: Week) => {
  const hours = Math.max(1, Math.ceil((began + WEEK - Date.now()) / 3_600_000))
  return hours > 24 ? count(Math.ceil(hours / 24), 'day') : count(hours, 'hour')
}
/** By this player's clock. */
const end = ({ began }: Week) => {
  const at = new Date(began + WEEK)
  return `${at.toLocaleDateString('en-US', { weekday: 'long' })} at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
const unknown = () => (away ? 'This week’s challenge can’t be reached right now.' : 'This week’s challenge is on its way.')

/** What the start screen says about it. */
export const teaser = () => { const week = thisWeek(); return week ? `${week.name}. ${about(week)}<br>${left(week)}` : unknown() }

/** How many players wait for somebody to play a week’s challenge with. `null`: nobody can be met. */
type Waiting = ((began: number) => number) | null
/** This week, with the past ones below it, or only the `past` one that was chosen. */
export function weeklyScreen(back: string, past: Week | undefined, waiting: Waiting) {
  const week = past ?? thisWeek()
  return `
    <section class="card menu">${back}${week ? challenge(week, !!past, waiting) : `
      <h2>Weekly challenge</h2>
      <p role="status">${unknown()}</p>`}${past ? '' : earlier(waiting)}
    </section>`
}
function challenge(week: Week, past: boolean, waiting: Waiting) {
  const { points } = readOptions(week.custom)
  const n = waiting?.(week.began)
  return `
      <h2>${week.name}</h2>
      <p>${about(week)}</p>${icons(changesOf(week.custom))}
      <p class="note">First to ${points === 'normal' ? 7 : points} · ${past ? `The challenge of ${datesOf(week)}` : `Until ${end(week)} · ${left(week)}`}</p>
      <div class="ways plain">${opponents(waiting !== null, n ? ['Find a player', `${n === 1 ? 'Somebody is' : `${n} players are`} waiting for you`] : undefined)}
      </div>${waiting ? '' : `
      <p class="note">Other players can’t be reached right now.</p>`}`
}
/** Those where somebody waits come first. */
function earlier(waiting: Waiting) {
  const weeks = pastWeeks().map((week) => ({ week, n: waiting?.(week.began) ?? 0 }))
  if (!weeks.length) return ''
  const all = weeks.reduce((sum, { n }) => sum + n, 0)
  return `
      <h3 class="title games">Past weeks<span role="status">${all ? `${all} waiting for a player` : ''}</span></h3>
      <div class="ranks past">${[...weeks.filter(({ n }) => n), ...weeks.filter(({ n }) => !n)].map(({ week, n }) => `<div data-card="${week.began}" class="game entry${n ? ' taken' : ''}"><button data-week="${week.began}"><b>${week.name} <span>${datesOf(week)}</span></b><small>${about(week)}</small>${n ? `<em><i class="pulse"></i>${n} waiting</em>` : ''}</button><button data-week="${week.began}" class="act" tabindex="-1" aria-label="Play ${week.name}">Play</button>${icons(changesOf(week.custom))}</div>`).join('')}</div>`
}

import { changesOf, readOptions } from '../core/custom'
import { COSMETICS, playable, rewardOf, WEEK, type Cosmetic, type Rule, type Week } from '../core/weekly'
import { away, datesOf, pastWeeks, thisWeek } from '../net/weeks'
import { opponents } from './opponents'
import { icons } from './tags'

/** Those that were earned, and whether each is turned on. */
type Earned = Partial<Record<Cosmetic, boolean>>
type Choice = (id: string, label: string, options: [does: string, text: string, on: boolean][]) => string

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

/** How many players wait for somebody to play by some rules with. `null`: nobody can be met. */
type Waiting = ((custom: string) => number) | null
/** This week, with the past ones below it, or only the `past` one that was chosen. */
export function weeklyScreen(back: string, past: Week | null, waiting: Waiting, earned: Earned) {
  const week = past ?? thisWeek()
  return `
    <section class="card menu">${back}${week ? challenge(week, !!past, waiting, earned) : `
      <h2>Weekly challenge</h2>
      <p role="status">${unknown()}</p>`}${past ? '' : earlier(waiting)}
    </section>`
}
function challenge(week: Week, past: boolean, waiting: Waiting, earned: Earned) {
  const reward = rewardOf(week)
  const item = reward && COSMETICS[reward].name.toLowerCase()
  const { points } = readOptions(week.custom)
  const n = waiting?.(week.custom)
  if (!playable(week)) return `
      <h2>${week.name}</h2>
      <p>This version of the game can’t play this challenge. Reload the page to get the latest one.</p>`
  return `
      <h2>${week.name}</h2>
      <p>${about(week)}</p>${icons(changesOf(week.custom), 'week')}
      <p class="note">First to ${points === 'normal' ? 7 : points} · ${past ? `The challenge of ${datesOf(week)}` : `Until ${end(week)} · ${left(week)}`}</p>${reward ? `
      <p class="prize">${reward in earned ? `You’ve earned the <b>${item}</b>.` : past ? `The <b>${item}</b> could only be earned in that week.` : `Finish a match, win or lose, to earn the <b>${item}</b>.`}</p>` : ''}
      <div class="ways plain">${opponents(waiting !== null, n ? ['Find a player', `${n === 1 ? 'Somebody is' : `${n} players are`} waiting for you`] : undefined)}
      </div>${waiting ? '' : `
      <p class="note">Other players can’t be reached right now.</p>`}`
}
/** Those where somebody waits come first. */
function earlier(waiting: Waiting) {
  const weeks = pastWeeks().map((week) => ({ week, n: playable(week) ? (waiting?.(week.custom) ?? 0) : 0 }))
  if (!weeks.length) return ''
  const all = weeks.reduce((sum, { n }) => sum + n, 0)
  return `
      <h3 class="title games">Past weeks<span role="status">${all ? `${all} waiting for a player` : ''}</span></h3>
      <div class="ranks past">${[...weeks.filter(({ n }) => n), ...weeks.filter(({ n }) => !n)].map(({ week, n }) => {
        const title = `<b>${week.name} <span>${datesOf(week)}</span></b>`
        return playable(week)
          ? `<button data-week="${week.custom}"${n ? ' class="taken"' : ''}>${title}<small>${about(week)}</small>${icons(changesOf(week.custom))}${n ? `<em><i class="pulse"></i>${n} waiting</em>` : ''}</button>`
          : `<div>${title}<small>No longer available</small></div>`
      }).join('')}</div>`
}

/** With the result of the match that earned it. */
export const prize = (cosmetic: Cosmetic) => `<p class="prize" role="status"><b>You earned the ${COSMETICS[cosmetic].name.toLowerCase()}!</b> It’s yours to keep. Turn it on or off in the settings.</p>`

/** The switches for what was earned, for the settings. */
export const rewards = (choice: Choice, earned: Earned) => (Object.keys(COSMETICS) as Cosmetic[]).filter((c) => c in earned)
  .map((c) => choice(`wear-${c}`, `${COSMETICS[c].name}. ${COSMETICS[c].about}`, [[`${c}-on`, 'On', !!earned[c]], [`${c}-off`, 'Off', !earned[c]]])).join('')

/** What finishing a match that begins now by these rules earns. That takes a holiday, and only during its week. */
export const earns = (custom: string) => { const week = thisWeek(); return week?.custom === custom ? rewardOf(week) : undefined }

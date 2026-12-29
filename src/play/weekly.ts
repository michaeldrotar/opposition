import { readOptions } from '../core/custom'
import { now } from '../core/now'
import { COSMETICS, rewardOf, ruleBy, ruleOf, startOf, weekOf, type Cosmetic, type Rule } from '../core/weekly'
import { opponents } from './opponents'

/** Those that were earned, and whether each is turned on. */
type Earned = Partial<Record<Cosmetic, boolean>>
type Choice = (id: string, label: string, options: [does: string, text: string, on: boolean][]) => string

export const thisWeek = () => weekOf(now())

/** What a rule says on this screen. */
export const about = (rule?: Rule) => (!rule ? '' : rule.tall && innerHeight > innerWidth ? rule.tall : rule.about)

const HOUR = 3_600_000
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'} left`
const left = () => {
  const hours = Math.ceil((startOf(thisWeek() + 1) - now()) / HOUR)
  return hours > 24 ? count(Math.ceil(hours / 24), 'day') : count(hours, 'hour')
}
/** By this player's clock. */
const end = () => {
  const at = new Date(startOf(thisWeek() + 1))
  return `${at.toLocaleDateString('en-US', { weekday: 'long' })} at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
/** True when what the screens say about the time has changed. */
let shown = Math.floor(now() / HOUR)
export function turned() {
  const was = shown
  shown = Math.floor(now() / HOUR)
  return was !== shown
}

/** What the start screen says about it. */
export const teaser = () => { const rule = ruleOf(thisWeek()); return `${rule.name}. ${about(rule)}<br>${left()}` }

/** `waiting`: how many players wait for somebody to play it with. `null`: there is no online play. */
export function weeklyScreen(back: string, waiting: number | null, earned: Earned) {
  const week = thisWeek()
  const rule = ruleOf(week)
  const reward = rewardOf(rule)
  const item = reward && COSMETICS[reward].name.toLowerCase()
  const { points } = readOptions(rule.custom)
  return `
    <section class="card menu">${back}
      <h2>${rule.name}</h2>
      <p>${about(rule)}</p>
      <p class="note">First to ${points === 'normal' ? 7 : points} · Until ${end()} · ${left()}</p>${reward ? `
      <p class="prize">${reward in earned ? `You’ve earned the <b>${item}</b>.` : `Finish a match, win or lose, to earn the <b>${item}</b>.`}</p>` : ''}
      <div class="ways plain">${opponents(waiting !== null, waiting ? ['Find a player', `${waiting === 1 ? 'Somebody is' : `${waiting} players are`} waiting for you`] : undefined)}
      </div>
      <p class="note">Next week: ${ruleOf(week + 1).name}. <a href="/#year">See the whole year</a></p>
    </section>`
}

/** With the result of the match that earned it. */
export const prize = (cosmetic: Cosmetic) => `<p class="prize" role="status"><b>You earned the ${COSMETICS[cosmetic].name.toLowerCase()}!</b> It’s yours to keep. Turn it on or off in the settings.</p>`

/** The switches for what was earned, for the settings. */
export const rewards = (choice: Choice, earned: Earned) => (Object.keys(COSMETICS) as Cosmetic[]).filter((c) => c in earned)
  .map((c) => choice(`wear-${c}`, `${COSMETICS[c].name}. ${COSMETICS[c].about}`, [[`${c}-on`, 'On', !!earned[c]], [`${c}-off`, 'Off', !earned[c]]])).join('')

/** What finishing a match by these rules earns, if they are a holiday's. */
export const earns = (custom: string) => rewardOf(ruleBy(custom))

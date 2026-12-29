import { readOptions } from '../core/custom'
import { ruleOf, type Rule } from '../core/daily'
import { dayOf } from '../core/day'
import { now as clock } from '../core/now'
import { opponents } from './opponents'

export const todaysRule = () => ruleOf(dayOf(clock()))

/** What a rule says on this screen. */
export const aboutRule = ({ about, tall }: Rule) => (tall && innerHeight > innerWidth ? tall : about)

/** When the next rule comes, by this player's clock. */
export function nextRule(now = clock()) {
  const at = new Date((dayOf(now) + 1) * 86_400_000)
  return `${at.getDate() === new Date(now).getDate() ? '' : 'tomorrow '}at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}

export const dailyNote = () => `Today’s rule, for everybody at once. The next one comes ${nextRule()}.`

/** The screen of the daily rule or of an event, with a `note` on how long it is on. `waiting`: how many players wait for somebody to play it with. `null`: there is no online play. */
export const ruleScreen = (rule: Rule, note: string, back: string, waiting: number | null) => `
    <section class="card menu">${back}
      <h2>${rule.name}</h2>
      <p>${aboutRule(rule)}</p>
      <p class="note">${note}</p>
      <div class="ways plain">${opponents(waiting !== null, waiting ? ['Find a player', `${waiting === 1 ? 'Somebody is' : `${waiting} players are`} waiting for you`] : undefined)}
      </div>
      <p class="note">First to ${readOptions(rule.custom).points === 'normal' ? 7 : readOptions(rule.custom).points}. It doesn’t count in your results.</p>
    </section>`

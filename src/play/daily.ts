import { readOptions } from '../core/custom'
import { ruleOf, type Rule } from '../core/daily'
import { dayOf } from '../core/day'
import { now as clock } from '../core/now'

export const todaysRule = () => ruleOf(dayOf(clock()))

/** What a rule says on this screen. */
export const aboutRule = ({ about, tall }: Rule) => (tall && innerHeight > innerWidth ? tall : about)

/** When the next rule comes, by this player's clock. */
export function nextRule(now = clock()) {
  const at = new Date((dayOf(now) + 1) * 86_400_000)
  return `${at.getDate() === new Date(now).getDate() ? '' : 'tomorrow '}at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}

export const dailyNote = () => `Today’s rule, for everybody at once. The next one comes ${nextRule()}.`

/** The screen of the daily rule or of an event, with a `note` on how long it is on. `waiting`: how many players wait for somebody to play it with. `null`: there is no online play. `hosting`: this player is one of them. */
export const ruleScreen = (rule: Rule, note: string, back: string, waiting: number | null, hosting: boolean) => `
    <section class="card menu">${back}
      <h2>${rule.name}</h2>
      <p>${aboutRule(rule)}</p>
      <p class="note">${note}</p>
      <div class="ways plain">
        <button data-do="bots" data-first><b>Play against AI</b><small>Pick one of seven rivals</small></button>
        ${waiting === null ? '' : hosting ? '<button data-do="lobby"><b>Back to waiting</b><small>You’re still in line for it</small></button>' : `<button data-do="anybody"><b>Play anybody online</b><small>${waiting ? `${waiting === 1 ? 'Somebody is' : `${waiting} players are`} waiting for you` : 'Wait for the next player'}</small></button>
        <button data-do="friend"><b>Play a friend online</b><small>Send them a link or a code</small></button>`}
      </div>
      <p class="note">First to ${readOptions(rule.custom).points === 'normal' ? 7 : readOptions(rule.custom).points}. It doesn’t count in your results.</p>
    </section>`

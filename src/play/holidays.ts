import { sceneOf, giftOf } from '../art'
import { COSMETICS, daysTo, lastDay, type Cosmetic, type Event } from '../core/holidays'
import { changesOf, readOptions } from '../core/custom'
import { holidaysOn, now } from '../net/holidays'
import { LOCAL } from '../net/studio'
import { opponents } from './opponents'
import { icons } from './tags'
import { about } from './weekly'

/** Those that were earned, and whether each is turned on. */
type Earned = Partial<Record<Cosmetic, boolean>>

const item = (cosmetic: Cosmetic) => COSMETICS[cosmetic].name.toLowerCase()
const left = (event: Event) => `Until ${lastDay(event)} · ${daysTo(event.ends, now())} left`

/** One for each holiday that is on, for the start screen. */
export const holidayButtons = () => holidaysOn().map((event) => `
        <button data-holiday="${event.id}" class="holiday" style="--c:${event.color}">${sceneOf(event.cosmetic)}<em>${event.greeting}</em><b>${event.name}</b><small>${left(event)}</small></button>`).join('')

/** Where one chooses who to play with, by the rules of a holiday that is on. `waiting`: how many players wait for somebody to do so with. `null`: nobody can be met. */
export function holidayScreen(back: string, event: Event, waiting: number | null, earned: Earned) {
  const { points } = readOptions(event.custom)
  const has = event.cosmetic in earned
  return `
    <section class="card menu">${back}
      <div class="holiday banner" style="--c:${event.color}">${sceneOf(event.cosmetic)}<em>${event.greeting}</em><h2>${event.name}</h2><small>${left(event)}</small></div>
      <p>${about(event)} First to ${points === 'normal' ? 7 : points}.</p>${icons(changesOf(event.custom), 'holiday')}
      <p class="prize">${giftOf(event.cosmetic)}<span>${has ? `You’ve earned the <b>${item(event.cosmetic)}</b>. Turn it on or off in the settings.` : `Finish a match, win or lose, to earn the <b>${item(event.cosmetic)}</b>.`}</span></p>
      <div class="ways plain">${opponents(waiting !== null, waiting ? ['Find a player', `${waiting === 1 ? 'Somebody is' : `${waiting} players are`} waiting for you`] : undefined)}
      </div>${waiting === null ? `
      <p class="note">Other players can’t be reached right now.</p>` : ''}
    </section>`
}

/** With the result of the match that earned it. */
export const prize = (cosmetic: Cosmetic) => `<p class="prize" role="status">${giftOf(cosmetic)}<span><b>You earned the ${item(cosmetic)}!</b> It’s yours to keep. Turn it on or off in the settings.</span></p>`

/** What finishing a holiday’s match that begins now earns. An admin who looks at another day earns nothing, except on a local copy. */
export const earns = (custom: string) => (LOCAL || Math.abs(now() - Date.now()) < 60_000 ? holidaysOn().find((event) => event.custom === custom)?.cosmetic : undefined)

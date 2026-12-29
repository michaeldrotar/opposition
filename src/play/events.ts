import { COSMETICS, dayName, eventOn, EVENTS, type Cosmetic } from '../core/calendar'

/** Those that were earned, and whether each is turned on. */
type Earned = Partial<Record<Cosmetic, boolean>>
type Choice = (id: string, label: string, options: [does: string, text: string, on: boolean][]) => string

/** On the start screen while an event is on. */
export function banner(earned: Earned) {
  const event = eventOn()
  if (!event) return ''
  const { name } = COSMETICS[event.cosmetic]
  return `<button data-do="events" class="event"><b>${event.name} is on until ${dayName(event.to)}</b><small>${event.cosmetic in earned ? `You’ve earned its ${name.toLowerCase()}` : `Finish any match to earn the ${name.toLowerCase()}`}</small></button>`
}

/** With the result of the match that earned it. */
export const prize = (cosmetic: Cosmetic) => `<p class="prize" role="status"><b>You earned the ${COSMETICS[cosmetic].name.toLowerCase()}!</b> It’s yours to keep. Turn it on or off under Events in the main menu.</p>`

/** What each event offers, with the switches for what was earned. */
export const eventsPage = (back: string, choice: Choice, earned: Earned) => `
    <section class="card menu">${back}
      <h2>Events</h2>
      <p>They come back every year. Finish any match while one is on, and what it offers is yours to keep.</p>
      ${EVENTS.map(({ id, name, season, from, to, about, cosmetic }) => {
        const { name: item, about: does } = COSMETICS[cosmetic]
        const on = earned[cosmetic]
        return `<article class="event">
        <h3>${name}</h3><small>${season} · ${dayName(from)} to ${dayName(to)}${eventOn()?.id === id ? ' · On now' : ''}</small>
        <p>${about}</p>
        ${on === undefined ? `<p>Earns the <b>${item.toLowerCase()}</b>. ${does}</p>` : choice(`wear-${cosmetic}`, `<b>${item}</b> · Earned. ${does}`, [[`${cosmetic}-on`, 'On', on], [`${cosmetic}-off`, 'Off', !on]])}
      </article>`
      }).join('')}
    </section>`

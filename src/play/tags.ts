import type { Change } from '../core/custom'
import './icons.css'

const said = ({ name, about }: Change) => (about ? `${name}. ${about}` : `${name}.`)
const sign = ({ icon: { draw, width = 24, odd } }: Change, label = '') =>
  `<span class="rule${odd ? ' odd' : ''}"${label && ` role="img" aria-label="${label}"`}><svg viewBox="0 0 ${width} 24" style="--w:${width}" aria-hidden="true">${draw}</svg></span>`
export const namesOf = (changes: Change[]) => changes.map(({ name }) => name).join(', ')

const split = (changes: Change[]) => [['Game rules', changes.filter(({ icon }) => !icon.odd)], ['Anomalies', changes.filter(({ icon }) => icon.odd)]] as const

/** Changes about the rules as icons: those of the game on one row, and the anomalies on the next. `fit` leaves out what has no room. */
export const rowsOf = (changes: Change[]) => !changes.length ? '' :
  `<div class="rows">${split(changes).map(([title, some]) => !some.length ? '' : `<span role="group" aria-label="${title}">${some.map((change) => sign(change, said(change))).join('')}<span class="rest" role="img" hidden></span></span>`).join('')}</div>`

/** The icons, and the details that take their place while they show. Those say what each one is, and are hidden at first. */
export const icons = (changes: Change[]) => !changes.length ? '' :
  `<div class="icons">${rowsOf(changes)}<ul class="told" hidden>${split(changes).flatMap(([, some]) => some).map((change) => `<li>${sign(change)}<span><b>${change.name}</b>${change.about ? ` <small>${change.about}</small>` : ''}</span></li>`).join('')}</ul></div>`

/** Show as many icons as fit on each row, and how many more there are. */
export function fit(root: HTMLElement) {
  for (const row of root.querySelectorAll<HTMLElement>('.rows > *')) {
    const rest = row.querySelector<HTMLElement>('.rest')!
    const all = [...row.querySelectorAll<HTMLElement>('.rule')]
    for (const el of all) el.hidden = false
    rest.hidden = true
    const end = row.getBoundingClientRect().right + 0.5
    const right = (el: HTMLElement) => el.getBoundingClientRect().right
    if (right(all.at(-1)!) <= end) continue
    rest.hidden = false
    rest.textContent = `+${all.length}`
    const room = end - rest.offsetWidth - 4
    const fits = all.filter((el) => right(el) <= room).length
    all.forEach((el, i) => { el.hidden = i >= fits })
    rest.textContent = `+${all.length - fits}`
    rest.setAttribute('aria-label', all.slice(fits).map((el) => el.ariaLabel).join(' '))
  }
}

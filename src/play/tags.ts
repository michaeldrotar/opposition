import type { Change } from '../core/custom'
import './icons.css'

const icon = ({ name, icon: { draw, width = 24, odd } }: Change, i: number, id: string) =>
  `<span data-name="${name}"${odd ? ' class="odd"' : ''} role="img" aria-label="${name}"${id && ` id="${id}-${i}" tabindex="${i ? -1 : 0}"`}><svg viewBox="0 0 ${width} 24" style="--w:${width}" aria-hidden="true">${draw}</svg></span>`
export const namesOf = (changes: Change[]) => changes.map(({ name }) => name).join(', ')

/**
 * Changes about the rules as icons: those of the game on one row, and the anomalies on the next.
 * `nameIcons` says their names, and `fit` leaves out what has no room. With an `id`, which no other
 * ones on the screen have, each can have the focus. Those inside a button go without.
 */
export function icons(changes: Change[], id = '') {
  const rows = [['Game rules', changes.filter(({ icon }) => !icon.odd)], ['Anomalies', changes.filter(({ icon }) => icon.odd)]] as const
  return !changes.length ? '' : `<span class="icons">${rows.map(([title, some], n) => !some.length ? '' : `<span role="group" aria-label="${title}">${some.map((change, i) => icon(change, i, id && `${id}-${n}`)).join('')}<span class="rest" data-name role="img"${id && ` id="${id}-${n}-rest" tabindex="-1"`} hidden></span></span>`).join('')}</span>`
}

/** Show as many icons as fit on each row, and how many more there are. */
export function fit(root: HTMLElement) {
  for (const row of root.querySelectorAll<HTMLElement>('.icons > *')) {
    const rest = row.querySelector<HTMLElement>('.rest')!
    const all = [...row.querySelectorAll<HTMLElement>('[data-name]')].filter((el) => el !== rest)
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
    rest.dataset.name = all.slice(fits).map((el) => el.dataset.name).join(', ')
    rest.setAttribute('aria-label', rest.dataset.name)
  }
}

/**
 * Say the name of the icon that somebody points at, focuses or taps. If something else has
 * the focus of a keyboard or controller, those of all the icons in the same `card` with it.
 */
export function nameIcons(root: HTMLElement, card: string) {
  const tip = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'tip', hidden: true, ariaHidden: 'true' }))
  let named: Element | null = null
  function show(el: Element | null | undefined, name = (el as HTMLElement | null)?.dataset.name) {
    named = el ?? null
    tip.hidden = !el || !name
    if (!el || !name) return
    tip.textContent = name
    const { left, top, bottom, width } = el.getBoundingClientRect()
    const x = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, left + (width - tip.offsetWidth) / 2))
    const above = top - tip.offsetHeight - 6
    tip.style.translate = `${x}px ${above < 6 ? bottom + 6 : above}px`
  }
  const iconAt = (target: EventTarget | null) => (target as Element | null)?.closest('.icons [data-name]')
  const focused = (target: EventTarget | null) => {
    const el = target as Element | null
    const all = !iconAt(el) && el?.matches('.pad *, :focus-visible') && el.closest(card)?.querySelector('.icons')
    if (all) show(all, [...all.querySelectorAll<HTMLElement>('[data-name]:not(.rest)')].map(({ dataset }) => dataset.name).join(', '))
    else show(iconAt(el))
  }
  root.addEventListener('pointerover', ({ target, pointerType }) => { if (pointerType !== 'touch') show(iconAt(target)) })
  // The click may have filled in the screen anew. One without a place is from a keyboard or controller.
  root.addEventListener('click', ({ clientX, clientY, detail }) => { if (detail) show(iconAt(document.elementFromPoint(clientX, clientY))) })
  root.addEventListener('focusin', ({ target }) => focused(target))
  root.addEventListener('focusout', () => show(null))
  // The focus brings what has it into view, so its name goes along.
  root.addEventListener('scroll', () => {
    const at = document.activeElement
    if (named?.isConnected && (named === at || at?.closest(card)?.contains(named))) focused(at)
    else show(null)
  }, { capture: true, passive: true })
}

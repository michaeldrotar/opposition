import type { Change } from '../core/custom'

const icon = ({ name, icon: { draw, width = 24, odd } }: Change, open: boolean) =>
  `<span data-name="${name}"${odd ? ' class="odd"' : ''}><svg viewBox="0 0 ${width} 24" style="--w:${width}" aria-hidden="true">${draw}</svg>${open ? name : ''}</span>`
/** Changes as icons, with their names if `open`. In an element of class `single`, `fit` leaves out those that don’t fit on it. */
export const icons = (changes: Change[], open = false) => `${changes.map((change) => icon(change, open)).join('')}<span class="rest" hidden></span>`
export const namesOf = (changes: Change[]) => changes.map(({ name }) => name).join(', ')

/**
 * Changes about the rules, as icons. Pointing at an icon says its name, and a click, a tap
 * or Enter spells all of them out. `line`: until then they take no more than one.
 */
export const tags = (changes: Change[], id: string, open: boolean, line = false, what = 'What it changes') =>
  `<button class="tags icons${line && !open ? ' single' : ''}" id="tags-${id}" data-do="tags-${id}" aria-expanded="${open}" aria-label="${what}: ${namesOf(changes)}">${icons(changes, open)}</button>`

/** Show as many icons as fit on each line, and how many more there are. */
export function fit(root: HTMLElement) {
  for (const line of root.querySelectorAll<HTMLElement>('.single')) {
    const all = [...line.querySelectorAll<HTMLElement>('[data-name]')]
    const rest = line.querySelector<HTMLElement>('.rest')!
    for (const el of all) el.hidden = false
    rest.hidden = true
    const end = line.getBoundingClientRect().right - parseFloat(getComputedStyle(line).paddingRight) + 0.5
    const right = (el: HTMLElement) => el.getBoundingClientRect().right
    if (!all.length || right(all.at(-1)!) <= end) continue
    rest.hidden = false
    rest.textContent = `+${all.length}`
    const room = end - rest.offsetWidth - 4
    const fits = all.filter((el) => right(el) <= room).length
    all.forEach((el, i) => { el.hidden = i >= fits })
    rest.textContent = `+${all.length - fits}`
  }
}

/** Show the name of the icon under the pointer in `tip`. Whoever taps gets all the names instead. */
export function nameIcons(root: HTMLElement, tip: HTMLElement) {
  root.addEventListener('pointerover', ({ target, pointerType }) => {
    const icon = pointerType !== 'touch' && (target as Element).closest<HTMLElement>('.icons:not([aria-expanded="true"]) [data-name]')
    tip.hidden = !icon
    if (!icon) return
    tip.textContent = icon.dataset.name!
    const { left, top, width } = icon.getBoundingClientRect()
    const x = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, left + (width - tip.offsetWidth) / 2))
    tip.style.translate = `${x}px ${top - tip.offsetHeight - 5}px`
  })
  root.addEventListener('scroll', () => { tip.hidden = true }, { capture: true, passive: true })
}

import { changesOf } from '../core/custom'

/**
 * What a custom game changes about the rules, as one row of icons. Pointing at an icon
 * says its name, and a click, a tap or Enter spells all of them out.
 */
export function tags(custom: string, id: string, open: boolean) {
  const changes = changesOf(custom)
  return `<button class="tags" id="tags-${id}" data-do="tags-${id}" aria-expanded="${open}" aria-label="What it changes: ${changes.map(({ name }) => name).join(', ')}">${changes.map(({ name, icon: { draw, width = 24, color } }) =>
    `<span data-name="${name}"><svg viewBox="0 0 ${width} 24" style="--w:${width}${color ? `;color:${color}` : ''}" aria-hidden="true">${draw}</svg>${open ? name : ''}</span>`).join('')}</button>`
}

/** Show the name of the icon under the pointer in `tip`. Whoever taps gets all the names instead. */
export function nameIcons(root: HTMLElement, tip: HTMLElement) {
  root.addEventListener('pointerover', ({ target, pointerType }) => {
    const icon = pointerType !== 'touch' && (target as Element).closest<HTMLElement>('.tags[aria-expanded="false"] [data-name]')
    tip.hidden = !icon
    if (!icon) return
    tip.textContent = icon.dataset.name!
    const { left, top, width } = icon.getBoundingClientRect()
    const x = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, left + (width - tip.offsetWidth) / 2))
    tip.style.translate = `${x}px ${top - tip.offsetHeight - 5}px`
  })
  root.addEventListener('scroll', () => { tip.hidden = true }, { capture: true, passive: true })
}

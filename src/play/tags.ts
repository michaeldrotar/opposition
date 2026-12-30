import type { Change } from '../core/custom'
import './icons.css'

const said = (name: string, about?: string) => (about ? `${name}. ${about}` : `${name}.`)
const icon = ({ name, about = '', icon: { draw, width = 24, odd } }: Change, i: number, id: string) =>
  `<span data-name="${name}" data-about="${about}"${odd ? ' class="odd"' : ''} role="img" aria-label="${said(name, about)}"${id && ` id="${id}-${i}" tabindex="${i ? -1 : 0}"`}><svg viewBox="0 0 ${width} 24" style="--w:${width}" aria-hidden="true">${draw}</svg></span>`
export const namesOf = (changes: Change[]) => changes.map(({ name }) => name).join(', ')
/** The same with what they do, for a button that has their icons in it. */
export const saidOf = (changes: Change[]) => changes.map(({ name, about }) => said(name, about)).join(' ')

/**
 * Changes about the rules as icons: those of the game on one row, and the anomalies on the next.
 * `nameIcons` says what they are, and `fit` leaves out what has no room. With an `id`, which no other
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
    rest.setAttribute('aria-label', all.slice(fits).map((el) => el.ariaLabel).join(' '))
  }
}

/**
 * Say what the icon is that somebody points at, focuses or taps. If something else in its `card`
 * has the focus of a keyboard or controller, that's all the icons there: with what they do as
 * long as there is room for it, or else only their names and the `hint`, which says how to `explain`.
 */
export function nameIcons(root: HTMLElement, card: string, hint = () => '') {
  const tip = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'tip', hidden: true, ariaHidden: 'true' }))
  /** An icon, or the `.icons` of a card. */
  let named: HTMLElement | null = null
  const iconAt = (target: EventTarget | null) => (target as Element | null)?.closest<HTMLElement>('.icons [data-name]') ?? null
  const shownIn = (el: Element | null) => [...el?.closest('.icons')?.querySelectorAll<HTMLElement>('[data-name]:not([hidden])') ?? []]

  function show(el: HTMLElement | null) {
    named?.removeAttribute('data-told')
    named = el
    tip.hidden = !el
    if (!el) return
    const whole = el.matches('.icons')
    const parts = whole ? [...el.querySelectorAll<HTMLElement>('[data-name]:not(.rest)')] : el.matches('.rest') ? [...el.parentElement!.querySelectorAll<HTMLElement>('[data-name][hidden]')] : [el]
    const fill = (full: boolean) => {
      tip.className = parts.length < 2 ? 'tip' : full ? 'tip many' : 'tip many names'
      tip.innerHTML = parts.map(({ dataset: { name, about }, className, firstElementChild }) => `<p>${parts.length < 2 ? '' : `<span class="${className}" data-name>${firstElementChild!.outerHTML}</span>`}<span><b>${name}</b>${full && about ? ` <small>${about}</small>` : ''}</span></p>`).join('') + (whole && !full ? hint() : '')
    }
    // Beside a card, or above or below an icon, but never on top of it.
    const { left, right, top, bottom } = (whole ? el.closest(card)! : el).getBoundingClientRect()
    const most = whole ? innerHeight * 0.6 : innerHeight
    const sides = [
      ...(whole ? [{ w: innerWidth - right - 14, h: most, x: () => right + 8, y: () => top }, { w: left - 14, h: most, x: () => left - 8 - tip.offsetWidth, y: () => top }] : []),
      ...[{ h: top - 14, y: () => top - 8 - tip.offsetHeight }, { h: innerHeight - bottom - 14, y: () => bottom + 8 }].map(({ h, y }) => ({ w: innerWidth, h: Math.min(h, most), x: () => (left + right - tip.offsetWidth) / 2, y })),
    ]
    const place = () => sides.find(({ w, h }) => tip.offsetWidth <= w && tip.offsetHeight <= h)
    fill(true)
    let side = place()
    if (!side && parts.length > 1) {
      fill(false)
      side = place()
    }
    const { x, y } = side ?? sides.at(-1)!
    const inside = (at: number, room: number) => Math.max(6, Math.min(room - 6, at))
    tip.style.translate = `${inside(x(), innerWidth - tip.offsetWidth)}px ${inside(y(), innerHeight - tip.offsetHeight)}px`
  }
  const focused = (el: Element | null) => show(iconAt(el) ?? (el?.matches('.pad *, :focus-visible') ? el.closest(card)?.querySelector<HTMLElement>('.icons') : null) ?? null)
  root.addEventListener('pointerover', ({ target, pointerType }) => { if (pointerType !== 'touch') show(iconAt(target)) })
  // The click may have filled in the screen anew. One without a place is from a keyboard or controller.
  root.addEventListener('click', ({ clientX, clientY, detail }) => { if (detail) show(iconAt(document.elementFromPoint(clientX, clientY))) })
  root.addEventListener('focusin', ({ target }) => focused(target as Element))
  root.addEventListener('focusout', () => show(null))
  // The focus brings what has it into view, so its name goes along.
  root.addEventListener('scroll', () => {
    const at = document.activeElement
    if (named?.isConnected && (named === at || at?.closest(card)?.contains(named))) focused(at)
    else show(null)
  }, { capture: true, passive: true })

  /** Point out one icon. */
  function tell(el: HTMLElement) {
    show(el)
    el.dataset.told = ''
  }
  return {
    /** Go through the icons of the card that has the focus, one at a time and then back to all of them, or through a row of icons if one of them has it. From elsewhere, go to the first ones on the screen. */
    explain() {
      const at = document.activeElement
      const icon = iconAt(at)
      const inside = at?.closest(card)?.querySelector<HTMLElement>('.icons')
      if (icon) {
        const all = shownIn(icon)
        all[(all.indexOf(icon) + 1) % all.length].focus()
      } else if (inside) {
        const all = shownIn(inside)
        const next = all[all.indexOf(named!) + 1]
        if (next) tell(next)
        else show(inside)
      } else {
        const [first] = shownIn(root.querySelector('.icons'))
        ;(first?.closest<HTMLElement>(card)?.querySelector('button') ?? first?.closest('button') ?? first)?.focus()
      }
    },
    /** Fill in the screen. If it is the `same` one as before, what is being read stays. */
    during(fill: () => void, same: boolean) {
      const { id = '', dataset } = named ?? {}
      const told = !!dataset && 'told' in dataset
      show(null)
      fill()
      const again = same && id && document.getElementById(id)
      if (!again || again.hidden) return
      if (told) tell(again)
      else show(again)
    },
  }
}

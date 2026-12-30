import type { Change } from '../core/custom'
import './icons.css'

const said = ({ name, about }: Change) => (about ? `${name}. ${about}` : `${name}.`)
const sign = ({ icon: { draw, width = 24, odd } }: Change, label = '') =>
  `<span class="rule${odd ? ' odd' : ''}"${label && ` role="img" aria-label="${label}"`}><svg viewBox="0 0 ${width} 24" style="--w:${width}" aria-hidden="true">${draw}</svg></span>`
export const namesOf = (changes: Change[]) => changes.map(({ name }) => name).join(', ')

/** The cards whose details are open. They stay open until somebody closes them, so that nothing moves while one goes through a list. */
const open = new Set<string>()

const split = (changes: Change[]) => [['Game rules', changes.filter(({ icon }) => !icon.odd)], ['Anomalies', changes.filter(({ icon }) => icon.odd)]] as const

/** Changes about the rules as icons: those of the game on one row, and the anomalies on the next. `fit` leaves out what has no room. */
export const rowsOf = (changes: Change[]) => !changes.length ? '' :
  `<div class="rows">${split(changes).map(([title, some]) => !some.length ? '' : `<span role="group" aria-label="${title}">${some.map((change) => sign(change, said(change))).join('')}<span class="rest" role="img" hidden></span></span>`).join('')}</div>`

/** The icons, and a button at their end that opens the details, which say what each one is. `id` tells the cards on a screen apart. */
export function parts(changes: Change[], id: string) {
  return {
    rows: `${rowsOf(changes)}
      <button class="unfold" data-fold="${id}" aria-expanded="${open.has(id)}" aria-label="Details: ${namesOf(changes)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7l7-7"/></svg></button>`,
    details: `<ul class="told"${open.has(id) ? '' : ' hidden'}>${split(changes).flatMap(([, some]) => some).map((change) => `<li>${sign(change)}<span><b>${change.name}</b>${change.about ? ` <small>${change.about}</small>` : ''}</span></li>`).join('')}</ul>`,
  }
}
/** The icons, whose place the details take. */
export function icons(changes: Change[], id: string) {
  const { rows, details } = parts(changes, id)
  return changes.length ? `<div class="icons">${rows}${details}</div>` : ''
}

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

/** What opens the details with a keyboard, for whoever uses one. */
const key = () => (document.activeElement?.matches(':focus-visible') ? '<kbd>I</kbd>' : '')

/**
 * Open and close the details of the cards in `root`, with their buttons or, for the one that has
 * the focus, with `I`. That one’s button shows the `hint`. `scroller` is what scrolls them up and down.
 */
export function folding(root: HTMLElement, cards: string, hint: () => string = key, scroller = document.documentElement) {
  /** The button of the card that has the focus, or else of the game that the whole screen is about, if it is in sight. */
  function here() {
    const card = document.activeElement?.closest(cards)
    const button = card && root.contains(card) ? card.querySelector<HTMLElement>('.unfold') : [...root.querySelectorAll<HTMLElement>('.unfold')].find((el) => !el.closest(cards))
    if (!button?.checkVisibility()) return null
    const { top, bottom } = button.getBoundingClientRect()
    return card || (bottom > view().top && top < view().bottom) ? button : null
  }
  function view() {
    const top = scroller === document.documentElement ? 0 : scroller.getBoundingClientRect().top
    return { top, bottom: top + scroller.clientHeight }
  }
  /** The top of it comes first if there is no room for all of it. */
  function reveal(el: Element) {
    const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(scroller)
    const high = view().top + (parseFloat(scrollPaddingTop) || 12)
    const low = view().bottom - (parseFloat(scrollPaddingBottom) || 12)
    const { top, bottom } = el.getBoundingClientRect()
    const by = top < high ? top - high : Math.max(0, Math.min(bottom - low, top - high))
    if (by) scroller.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  function turn(button: HTMLElement) {
    const id = button.dataset.fold!
    const card = button.closest(cards) ?? button.parentElement!
    const content = scroller.firstElementChild as HTMLElement
    const [top, start] = [card.getBoundingClientRect().top, content.offsetTop]
    const opens = !open.delete(id)
    if (opens) open.add(id)
    button.setAttribute('aria-expanded', String(opens))
    card.querySelector<HTMLElement>('.told')!.hidden = !opens
    fit(card as HTMLElement)
    // What is in the middle of its screen would move up as it grows.
    if (content.offsetTop !== start) Object.assign(scroller.style, { alignItems: 'start', paddingTop: `${start}px` })
    scroller.scrollTop += card.getBoundingClientRect().top - top
    const at = document.activeElement
    reveal(!at || card.contains(at) || at.contains(card) ? card : at)
  }
  let hinted: HTMLElement | null = null
  let how = ''
  function mark() {
    const button = here()
    const html = button ? hint() : ''
    if (html === how && (!html || (button === hinted && button?.querySelector('.how')))) return
    hinted?.querySelector('.how')?.remove()
    hinted = button
    how = html
    if (html) button!.insertAdjacentHTML('afterbegin', `<span class="how">${html}</span>`)
  }
  const toggle = () => { const button = here(); if (button) turn(button) }

  root.addEventListener('click', ({ target }) => { const button = (target as Element).closest<HTMLElement>('.unfold'); if (button) turn(button) })
  addEventListener('keydown', ({ code, target, repeat, metaKey, ctrlKey, altKey }) => {
    if (code === 'KeyI' && !repeat && !metaKey && !ctrlKey && !altKey && !(target as Element).matches('input:not([type="range"]), select')) toggle()
  })
  for (const type of ['focusin', 'focusout']) document.addEventListener(type, mark)
  root.addEventListener('scroll', mark, { passive: true })
  return {
    toggle,
    /** Say in the right place what opens the details. To be called after the screen was filled in. */
    mark,
  }
}

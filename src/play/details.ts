import { fit } from './tags'

/** Which card is selected: the one that somebody went to or pressed last, or else the one that is in use. */
export const selected = <T extends { id: string; used: boolean }>(cards: T[], chosen: string) => cards.find(({ id }) => id === chosen) ?? cards.find(({ used }) => used)

/**
 * Whether games say what their icons mean: one switch for every screen, at its top. While it is on,
 * the selected card says so, or if there is none, the game that the whole screen is about. It is
 * never more than one.
 */
export class Details {
  on = false
  private chosen = ''

  constructor(private sheet: HTMLElement, private button: HTMLElement) {}

  private get cards() {
    return [...this.sheet.querySelectorAll<HTMLElement>('.entry')].map((el) => ({ el, id: el.dataset.card!, used: el.firstElementChild!.getAttribute('aria-pressed') === 'true' }))
  }
  get card() { return selected(this.cards, this.chosen)?.el }

  toggle() {
    if (this.button.hidden) return
    const { sheet, card } = this
    const at = document.activeElement
    const stays = (at !== sheet && sheet.contains(at) && at) || card
    this.hold(() => stays, () => { this.on = !this.on })
    this.show(stays)
  }
  /** Select this card, or none. */
  choose(card?: HTMLElement | null) {
    const id = card?.dataset.card ?? ''
    if (id === this.chosen) return
    const at = card ?? document.activeElement
    this.hold(() => at, () => { this.chosen = id })
  }
  /** A new screen has nothing selected yet. */
  forget() {
    this.chosen = ''
    this.sheet.removeAttribute('style')
  }
  /** Bring it into view, with all of its card if there is room. */
  show(el?: Element | null) {
    (el?.closest('.entry') ?? el)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  /** Make a change to the screen that leaves `what` in the same place, if it was in sight. */
  hold(what: () => Element | null | undefined, change: () => void) {
    const { sheet } = this
    const place = () => { const el = what(); return el && sheet.contains(el) ? (el.closest('.entry') ?? el).getBoundingClientRect() : null }
    const was = place()
    const start = (sheet.firstElementChild as HTMLElement | null)?.offsetTop ?? 0
    const { scrollTop } = sheet
    change()
    this.update()
    // What is in the middle of its screen would move whenever its height changes.
    if ((sheet.firstElementChild as HTMLElement | null)?.offsetTop !== start) Object.assign(sheet.style, { alignItems: 'start', paddingTop: `${start}px` })
    sheet.scrollTop = scrollTop
    const { top, bottom } = sheet.getBoundingClientRect()
    const now = place()
    if (was && now && was.bottom > top && was.top < bottom) sheet.scrollTop += now.top - was.top
  }
  /** Open what should be, and close everything else. To be called after the screen was filled in. */
  update() {
    const { sheet, on, card, button } = this
    const all = [...sheet.querySelectorAll<HTMLElement>('.told')]
    const open = !on ? undefined : card ? card.querySelector('.told') : all.find((el) => !el.closest('.entry'))
    for (const el of all) el.hidden = el !== open
    for (const { el } of this.cards) {
      el.classList.toggle('selected', on && el === card)
      if (on) el.firstElementChild!.setAttribute('aria-expanded', String(el === card))
      else el.firstElementChild!.removeAttribute('aria-expanded')
    }
    fit(sheet)
    button.hidden = !all.length
    button.setAttribute('aria-pressed', String(on))
    document.body.classList.toggle('choosing', on && !open)
  }
}

export type Way = 'up' | 'down' | 'left' | 'right'
export type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>

/** Which box comes after the one at `at`. They are in reading order. Left and right follow it, up and down go to the box of the next row that starts closest to it, and all of them go round at the ends. So every box can be reached. */
export function next(boxes: Box[], at: number, way: Way) {
  const { length } = boxes
  if (way === 'left' || way === 'right') return (at + (way === 'left' ? -1 : 1) + length) % length
  const rows: number[][] = []
  boxes.forEach((box, i) => {
    const last = boxes[i - 1]
    if (last && box.left >= last.right - 1 && box.top < last.bottom && box.bottom > last.top) rows.at(-1)!.push(i)
    else rows.push([i])
  })
  const row = rows[(rows.findIndex((r) => r.includes(at)) + (way === 'up' ? -1 : 1) + rows.length) % rows.length]
  const far = (i: number) => Math.abs(boxes[i].left - boxes[at].left)
  return row.reduce((a, b) => (far(b) < far(a) ? b : a))
}

/** The buttons, links, fields and icons on the screen, those at the top first. An open screen covers the buttons of a replay. A link to another website would lead to where a controller can't come back from. */
function choices() {
  const seen = (what: string) => [...document.querySelectorAll<HTMLElement>(what)].filter((el) => el.checkVisibility({ visibilityProperty: true }))
  const sheet = seen('#sheet :is(button, a[href^="/"], input, .icons [id])')
  return [...seen('#bar button'), ...(sheet.length ? sheet : seen('#film button'))]
}

/** Moves the focus through the menus, and makes sure that there always is one. */
export class Focus {
  private last: HTMLElement | null = null
  /** Where that was, in case it goes away. */
  private box: Box | null = null

  /** Forget where it was. The next screen has its own first choice. */
  forget() { this.last = this.box = null }

  go(way: Way) {
    const all = choices()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const el = all[at]
    if (el instanceof HTMLInputElement && el.type === 'range' && (way === 'left' || way === 'right')) {
      if (way === 'left') el.stepDown()
      else el.stepUp()
      el.dispatchEvent(new Event('input', { bubbles: true }))
    } else if (all.length) all[at < 0 ? 0 : next(all.map((e) => e.getBoundingClientRect()), at, way)].focus({ preventScroll: true })
  }
  press() {
    const el = document.activeElement
    if (el instanceof HTMLInputElement) return el.form?.requestSubmit()
    if (!(el instanceof HTMLElement) || !choices().includes(el)) return
    el.click()
    // Some buttons let go of the focus, so that no key presses them during a match.
    if (document.activeElement === document.body && el.checkVisibility()) el.focus()
  }
  /** Once per frame. If what had the focus is gone, whatever is closest gets it, and on a new screen its first choice. */
  keep() {
    const sheet = document.getElementById('sheet')!
    let el = document.activeElement as HTMLElement
    if (el === this.last && el.isConnected && el.checkVisibility({ visibilityProperty: true })) return void (this.box = el.getBoundingClientRect())
    const all = choices()
    if (!all.includes(el)) {
      const inside = all.filter((e) => !e.closest('#bar'))
      const { box } = this
      const far = (e: HTMLElement) => {
        const { left, right, top, bottom } = e.getBoundingClientRect()
        return Math.hypot(Math.max(left - box!.right, box!.left - right, 0), Math.max(top - box!.bottom, box!.top - bottom, 0))
      }
      const to = box && el !== sheet && all.length ? all.reduce((a, b) => (far(b) < far(a) ? b : a)) : inside.find((e) => 'first' in e.dataset) ?? inside[0]
      if (!to) return
      to.focus({ preventScroll: true })
      el = to
    }
    this.last = el
    // What is above the first choice comes into view with it.
    const first = all.find((e) => sheet.contains(e))
    if (first && (!sheet.contains(el) || el.getBoundingClientRect().top < first.getBoundingClientRect().bottom)) sheet.scrollTop = 0
    el.scrollIntoView({ block: 'nearest' })
    this.box = el.getBoundingClientRect()
  }
}

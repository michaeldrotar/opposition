import { changesOf } from '../core/custom'
import { WEEK, type Week } from '../core/weekly'
import { away, dayOf, datesOf, followWeeks, pastWeeks, thisWeek, weekOf } from '../net/weeks'
import { fit, folding, parts } from '../play/tags'
import { glow } from './glow'

/** This week and the past ones, as tiles. The one that somebody points at, focuses or taps shows a match by its rules behind its text. */
function tile(week: Week) {
  const on = week === thisWeek()
  // The arrow keys go from tile to tile.
  const link = (address: string, text: string) => `<a href="${address}" data-stop tabindex="-1">${text}</a>`
  const { rows, details } = parts(changesOf(week.custom), dayOf(week))
  return `<div role="listitem" class="week${on ? ' now' : ''}" data-week="${week.began}"><div class="face">${on ? '<div class="glow" aria-hidden="true"></div>' : ''}
    <time datetime="${dayOf(week)}">${on ? '<em>This week</em> ' : ''}${datesOf(week)}</time>
    <h4>${week.name}</h4>
    ${on ? link('/play?weekly', 'Play it now') : link(`/play?weekly=${dayOf(week)}`, `Play it<span class="hidden">: ${week.name}</span>`)}
    ${week.custom ? `<div class="icons">${rows}</div>` : ''}${week.custom.includes('chaos:on') ? '<p class="twist"></p>' : ''}
    <p class="about">${week.about}</p></div>
    ${week.custom ? details : ''}
  </div>`
}
/** In the place of this week, until it is known. */
const unknown = () => `<div role="listitem" class="week now empty"><div class="face"><time><em>This week</em></time><p class="about" role="status">${away ? 'The challenge can’t be reached right now.' : 'The challenge is on its way.'}</p></div></div>`

const list = document.getElementById('weeks')!
let shown = ''
/** Whatever depends on the size of the tiles. */
function size() {
  fit(list)
  const now = thisWeek()
  const face = list.querySelector<HTMLElement>('.now .face')
  if (now && face) glow(face, changesOf(now.custom), now.began / WEEK)
}
/** The newest first. The past ones are in pairs, one above the other, so that one that gets taller moves only the one below it. */
function fill() {
  const now = thisWeek()
  const past = pastWeeks().map(tile)
  const html = (now ? tile(now) : unknown()) + past.map((one, i) => (i % 2 ? '' : `<div class="pair">${one}${past[i + 1] ?? ''}</div>`)).join('')
  if (shown === (shown = html)) return
  drop()
  list.innerHTML = html
  size()
  list.scrollLeft = 0
  stay(stops()[0])
}

/** The week that is picked, and what stops its match. */
let picked: HTMLElement | null = null
let stop = () => {}
let soon = 0
/** Without WebGL 2 there is only the text. */
let able = typeof WebGL2RenderingContext !== 'undefined'
const alone = () => { stop(); stop = () => {}; able = false }

/** What Chaos has picked for this point of the match. */
const told = (week: HTMLElement, name: string) => {
  const twist = week.querySelector('.twist')
  if (twist) twist.textContent = name
}
async function look(week: HTMLElement) {
  try {
    const live = await import('./live')
    if (picked !== week || !able) return
    stop = live.show(week.querySelector('.face')!, weekOf(+week.dataset.week!)!, (name) => told(week, name), alone)
  } catch { alone() }
}
function pick(week: HTMLElement) {
  if (week === picked) return
  drop()
  picked = week
  week.classList.add('on')
  // Not for one that the pointer only passes.
  if (able) soon = window.setTimeout(() => void look(week), 120)
}
function drop(week = picked) {
  if (!week || week !== picked) return
  clearTimeout(soon)
  picked = null
  week.classList.remove('on')
  stop()
  stop = () => {}
  told(week, '')
}
const weekAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('.week:not(.empty)') : null)
// A finger also enters what it only scrolls.
list.addEventListener('pointerover', (e) => { const week = weekAt(e.target); if (week && e.pointerType !== 'touch') pick(week) })
list.addEventListener('pointerout', (e) => { const week = weekAt(e.target); if (week && e.pointerType !== 'touch' && week !== weekAt(e.relatedTarget) && !week.querySelector(':focus-visible')) drop(week) })
list.addEventListener('click', (e) => { const week = weekAt(e.target); if (week) pick(week) })
list.addEventListener('focusin', (e) => { const week = weekAt(e.target); if (week) pick(week) })
list.addEventListener('focusout', (e) => { if (weekAt(e.target) !== weekAt(e.relatedTarget)) drop(weekAt(e.target)) })
document.addEventListener('pointerdown', (e) => { if (!weekAt(e.target)) drop() })

/** The arrow keys go to the nearest tile on that side. */
const WAYS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const stops = () => [...list.querySelectorAll<HTMLElement>('[data-stop]')]
/** The Tab key stops only at this tile, at its link and at the button for its details. */
function stay(at?: HTMLElement) {
  if (at) for (const el of list.querySelectorAll<HTMLElement>('[data-stop], .unfold')) el.tabIndex = weekAt(el) === weekAt(at) ? 0 : -1
}
const middle = (stop: HTMLElement) => { const box = stop.closest('.face')!.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2] }
list.addEventListener('keydown', (e) => {
  const all = stops()
  const from = all.findIndex((stop) => weekAt(stop) === weekAt(e.target))
  const way = WAYS[e.key]
  if (from < 0 || (!way && e.key !== 'Home' && e.key !== 'End')) return
  e.preventDefault()
  let to = e.key === 'Home' ? all[0] : all.at(-1)!
  if (way) {
    const [x, y] = middle(all[from])
    const far = (stop: HTMLElement) => {
      const [dx, dy] = middle(stop).map((at, i) => at - [x, y][i])
      const ahead = dx * way[0] + dy * way[1]
      return ahead < 9 ? Infinity : ahead + 3 * Math.abs(dx * way[1] + dy * way[0])
    }
    // Of two that are just as far, the newer one.
    to = all.reduce((best, stop) => (far(stop) < far(best) - 1 ? stop : best))
    if (far(to) === Infinity) return
  }
  to.focus()
})
list.addEventListener('focusin', (e) => stay(stops().find((stop) => weekAt(stop) === weekAt(e.target))))

/** For a mouse whose wheel only goes up and down. */
const turns = [...document.querySelectorAll<HTMLElement>('#turns button')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')
for (const [i, button] of turns.entries()) button.addEventListener('click', () => list.scrollBy({ left: (i ? 0.8 : -0.8) * list.clientWidth, behavior: calm.matches ? 'instant' : 'smooth' }))
const ends = () => {
  document.getElementById('turns')!.hidden = list.scrollWidth <= list.clientWidth
  ;[list.scrollLeft < 2, list.scrollLeft > list.scrollWidth - list.clientWidth - 2].forEach((end, i) => turns[i].setAttribute('aria-disabled', String(end)))
}
list.addEventListener('scroll', ends, { passive: true })
new ResizeObserver(() => { size(); ends() }).observe(list)
const details = folding(list, '.week')

const update = () => { fill(); ends(); details.mark() }
update()
void followWeeks(update)

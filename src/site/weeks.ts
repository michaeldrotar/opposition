import { randoms } from '../core/sim'
import { COSMETICS, partsOf, playable, rewardOf, type Cosmetic, type Week } from '../core/weekly'
import { away, dayOf, datesOf, followWeeks, pastWeeks, thisWeek, weekBy } from '../net/weeks'
import { shapesOf, type Shape } from './shapes'

/** This week and the past ones, as tiles. The one that somebody points at, focuses or taps shows a match by its rules behind its text. */
const dice = randoms(9)
const many = (n: number, f: (x: number, y: number, r: number) => string) => [...Array(n)].map(() => f(dice() * 240, dice() * 170, dice())).join('')
/** What a holiday looks like, by what it gives. */
const ART: Record<Cosmetic, string> = {
  corona:
    `<defs><radialGradient id="e"><stop offset=".55" stop-color="#ffb65c"/><stop offset=".7" stop-color="#e0561c" stop-opacity=".6"/><stop offset="1" stop-color="#e0561c" stop-opacity="0"/></radialGradient></defs><rect width="240" height="170" fill="#170a08"/>` +
      many(30, (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd9a0" opacity=".6"/>`) +
      `<circle cx="120" cy="82" r="78" fill="url(#e)"/><circle cx="120" cy="82" r="44" fill="#080303"/><path d="M14 40v46" stroke="#ffb65c" stroke-width="6" stroke-linecap="round"/><path d="M226 90v46" stroke="#ffe2b4" stroke-width="6" stroke-linecap="round"/><circle cx="190" cy="112" r="5" fill="#fff"/>`,
  aurora:
    `<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#0a1d3c"/><stop offset="1" stop-color="#2d5f86"/></linearGradient></defs><rect width="240" height="170" fill="url(#a)"/><path d="M0 60C50 10 90 70 140 34S210 40 240 14V44C200 74 170 60 130 74S40 60 0 96Z" fill="#5cf0c6" opacity=".35"/><path d="M0 84C60 40 110 92 160 58S220 60 240 44V60C200 86 160 84 120 98S40 92 0 112Z" fill="#b995ff" opacity=".3"/><path d="M0 142C40 122 74 150 120 138S200 126 240 144V170H0Z" fill="#eef6ff"/><path d="M0 156C60 140 130 166 240 150V170H0Z" fill="#bcd6ee"/>` +
      many(44, (x, y, r) => `<circle cx="${x}" cy="${y * 0.85}" r="${r * 2 + 0.7}" fill="#fff" opacity=".85"/>`),
  firework:
    `<rect width="240" height="170" fill="#0b0a24"/>` +
      (
        [
          [78, 62, 44, '#ff86c6'],
          [170, 48, 34, '#5cf0c6'],
          [146, 118, 28, '#ffd766'],
        ] as [number, number, number, string][]
      )
        .map(([x, y, r, c]) =>
          [...Array(16)]
            .map((_, i) => {
              const a = (i * Math.PI) / 8,
                k = r * (i % 2 ? 1 : 0.8)
              return `<path d="M${x + Math.cos(a) * k * 0.3} ${y + Math.sin(a) * k * 0.3}L${x + Math.cos(a) * k} ${y + Math.sin(a) * k}" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/><circle cx="${x + Math.cos(a) * k * 1.2}" cy="${y + Math.sin(a) * k * 1.2}" r="1.8" fill="#fff"/>`
            })
            .join(''),
        )
        .join('') +
      `<path d="M40 170Q46 110 76 74" stroke="#ff86c6" stroke-width="2" fill="none" opacity=".5"/>`,
  meteor:
    `<defs><linearGradient id="p" x2="0" y2="1"><stop stop-color="#0a0f33"/><stop offset="1" stop-color="#4a3570"/></linearGradient><linearGradient id="q" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect width="240" height="170" fill="url(#p)"/>` +
      many(50, (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 1.2}" fill="#fff" opacity=".7"/>`) +
      [
        [150, 14, 92],
        [214, 40, 70],
        [96, 30, 56],
        [232, 92, 64],
      ]
        .map(([x, y, l]) => `<path d="M${x} ${y}l${-l} ${l * 0.62 - 1}l1 2.6z" fill="url(#q)"/><circle cx="${x - l}" cy="${y + l * 0.62}" r="3" fill="#fff"/>`)
        .join('') +
      `<path d="M0 170V146L40 128L82 150L130 122L176 148L240 126V170Z" fill="#120d26"/>`,
}
const HUE: Record<Cosmetic, string> = { corona: '#ff9a4d', aurora: '#5cf0c6', firework: '#ff86c6', meteor: '#b3a6ff' }

const icon = (lines: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${lines}</svg>`
const art = (cosmetic: Cosmetic) => `<svg class="art" viewBox="0 0 240 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[cosmetic]}</svg>`
const item = (cosmetic: Cosmetic) => `<b>${COSMETICS[cosmetic].name.toLowerCase()}</b>`
function tile(week: Week, shape: Shape) {
  const on = week === thisWeek()
  const open = playable(week)
  const reward = rewardOf(week)
  const parts = partsOf(week).anomalies.map((m) => `<i${m.custom === 'chaos:on' ? ' data-chaos' : ''}>${icon(m.icon)}<span>${m.name}</span></i>`)
  // Of all these only one is a stop for the Tab key. The arrow keys go from there to the others.
  const link = (address: string, text: string) => `<a href="${address}" data-stop tabindex="-1">${text}</a>`
  return `<li class="${shape}"><div class="week${on ? ' now' : ''}${week.season ? ' holiday' : ''}${open ? '' : ' gone'}" data-week="${week.custom}"${reward ? ` style="--c:${HUE[reward]}"` : ''}>
    ${reward ? art(reward) : ''}
    <time datetime="${dayOf(week)}">${on ? '<em>This week</em> ' : ''}${datesOf(week)}${week.season ? ` · ${week.season}` : ''}</time>
    <h4>${week.name}</h4>
    ${reward ? `<p class="gift">${on ? `Earns the ${item(reward)}` : `Earned the ${item(reward)} in its week`}</p>` : ''}
    ${parts.length && open ? `<p class="parts">${parts.join('')}</p>` : ''}
    <p class="about">${open ? week.about : 'No longer available'}</p>
    ${!open ? '' : on ? link('/play?weekly', 'Play it now') : link(`/play?weekly=${dayOf(week)}`, `Play it<span class="hidden">: ${week.name}</span>`)}
  </div></li>`
}
/** In the place of this week, until it is known. */
const unknown = () => `<li class="large"><div class="week now gone"><time><em>This week</em></time><p class="about" role="status">${away ? 'The challenge can’t be reached right now.' : 'The challenge is on its way.'}</p></div></li>`

const list = document.getElementById('weeks')!
let shown = ''
/** The newest first, in the order in which they were. */
function fill() {
  const now = thisWeek()
  const weeks = [...(now ? [now] : []), ...pastWeeks()]
  const shapes = shapesOf(weeks.map((week) => week === now || !!week.season))
  const html = (now ? '' : unknown()) + weeks.map((week, i) => tile(week, shapes[i])).join('')
  if (shown === (shown = html)) return
  drop()
  list.innerHTML = html
  list.scrollLeft = 0
  stops()[0]?.setAttribute('tabindex', '0')
  const reward = now && playable(now) && rewardOf(now)
  const banner = document.getElementById('holiday')!
  banner.hidden = !reward
  banner.innerHTML = ''
  if (reward) {
    banner.style.setProperty('--c', HUE[reward])
    banner.innerHTML = `${art(reward)}<b>${now.season}: ${now.name}</b><span>${now.about} Finish one match this week, win or lose, and the ${item(reward)} is yours for good.</span><a class="play" href="/play?weekly">Play it now</a>`
  }
}

/** The week that is picked, and what stops its match. */
let picked: HTMLElement | null = null
let stop = () => {}
let soon = 0
/** Without WebGL 2 there is only the text. */
let able = typeof WebGL2RenderingContext !== 'undefined'
const alone = () => { stop(); stop = () => {}; able = false }

const told = (week: HTMLElement, name: string) => {
  const chaos = week.querySelector('[data-chaos] span')
  if (chaos) chaos.textContent = name ? `Chaos: ${name}` : 'Chaos'
}
async function look(week: HTMLElement) {
  try {
    const live = await import('./live')
    if (picked !== week || !able) return
    stop = live.show(week, weekBy(week.dataset.week!)!, (name) => told(week, name), alone)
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
const weekAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('.week:not(.gone)') : null)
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
const middle = (stop: HTMLElement) => { const box = weekAt(stop)!.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2] }
list.addEventListener('keydown', (e) => {
  const all = stops()
  const from = all.indexOf(e.target as HTMLElement)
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
list.addEventListener('focusin', (e) => { const all = stops(); if (all.includes(e.target as HTMLElement)) for (const stop of all) stop.tabIndex = stop === e.target ? 0 : -1 })

/** For a mouse whose wheel only goes up and down. */
const turns = [...document.querySelectorAll<HTMLElement>('#turns button')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')
for (const [i, button] of turns.entries()) button.addEventListener('click', () => list.scrollBy({ left: (i ? 0.8 : -0.8) * list.clientWidth, behavior: calm.matches ? 'instant' : 'smooth' }))
const ends = () => {
  document.getElementById('turns')!.hidden = list.scrollWidth <= list.clientWidth
  ;[list.scrollLeft < 2, list.scrollLeft > list.scrollWidth - list.clientWidth - 2].forEach((end, i) => turns[i].setAttribute('aria-disabled', String(end)))
}
list.addEventListener('scroll', ends, { passive: true })
new ResizeObserver(ends).observe(list)

const update = () => { fill(); ends() }
update()
void followWeeks(update)

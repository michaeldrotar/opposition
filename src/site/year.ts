import { now } from '../core/now'
import { randoms } from '../core/sim'
import { COSMETICS, partsOf, ruleOf, startOf, weekOf, type Cosmetic } from '../core/weekly'
import { calendarFrom, isBig, pack } from './pack'

/** The weeks to come, as tiles. The one that somebody points at, focuses or taps shows a match by its rules behind its text. */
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

const DAY = 86_400_000
const day = (time: number, look: Intl.DateTimeFormatOptions) => new Date(time).toLocaleDateString('en-US', { timeZone: 'UTC', ...look })
/** Such as `Jan 11 – 17` or `Jan 25 – Feb 1`. The first week that begins in a month has its whole name, and in January the year. */
const dates = (week: number) => {
  const [from, to] = [startOf(week), startOf(week) + 6 * DAY]
  const [a, b] = [from, to].map((time) => day(time, { month: 'short' }))
  const days = `${day(from, { day: 'numeric' })} – ${a === b ? '' : `${b} `}${day(to, { day: 'numeric' })}`
  if (new Date(from).getUTCDate() > 7) return `${a} ${days}`
  return `<b>${day(from, { month: 'long' })}</b> ${days}${a === 'Jan' ? `, ${day(from, { year: 'numeric' })}` : ''}`
}

const FIRST = weekOf(now())
const WEEKS = calendarFrom(FIRST)
const { spots } = pack(WEEKS.map((week) => isBig(week, FIRST)))

const icon = (lines: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${lines}</svg>`
function tile(week: number, i: number) {
  const rule = ruleOf(week)
  const holiday = 'cosmetic' in rule ? rule : undefined
  const parts = partsOf(rule).anomalies.map((m) => `<i${m.custom === 'chaos:on' ? ' data-chaos' : ''}>${icon(m.icon)}<span>${m.name}</span></i>`)
  const on = week === FIRST
  const [size, { column, row }] = [isBig(week, FIRST) ? 2 : 1, spots[i]]
  const wait = i === 1 ? 'next week' : `in ${i} weeks`
  // Of all these only one is a stop for the Tab key. The arrow keys go from there to the others.
  const stop = `data-stop tabindex="${on ? 0 : -1}"`
  return `<li style="--column:${column + 1};--row:${row + 1};--size:${size}"><div class="week${on ? ' now' : ''}${holiday ? ' holiday' : ''}" data-week="${week}"${holiday ? ` style="--c:${HUE[holiday.cosmetic]}"` : ''}${holiday && !on ? ` ${stop} role="group" aria-label="${rule.name}"` : ''}>
    ${holiday ? `<svg class="art" viewBox="0 0 240 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[holiday.cosmetic]}</svg>` : ''}
    <time datetime="${new Date(startOf(week)).toISOString().slice(0, 10)}">${on ? '<em>This week</em> ' : ''}${dates(week)}${holiday ? ` · ${holiday.season}` : ''}</time>
    <h4>${rule.name}</h4>
    ${holiday ? `<p class="gift">Earns the <b>${COSMETICS[holiday.cosmetic].name.toLowerCase()}</b></p>` : ''}
    ${parts.length ? `<p class="parts">${parts.join('')}</p>` : ''}
    <p class="about">${rule.about}</p>
    ${on ? `<a href="/play?weekly" ${stop}>Play it now</a>` : holiday ? `<p class="soon"><span>Opens </span>${wait}</p>` : `<a href="/play?custom=${encodeURIComponent(rule.custom)}" ${stop}>Try it<span class="hidden">: ${rule.name}</span></a>`}
  </div></li>`
}

const list = document.getElementById('weeks')!
list.innerHTML = WEEKS.map(tile).join('')
document.getElementById('this-week')!.innerHTML = `This week it’s ${ruleOf(FIRST).name}. <a href="/play?weekly">Play it now</a>`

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
    stop = live.hide
    live.show(week, ruleOf(Number(week.dataset.week)), (name) => told(week, name), alone)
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
const weekAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('.week') : null)
for (const week of list.querySelectorAll<HTMLElement>('.week')) {
  // A finger also enters what it only scrolls.
  week.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') pick(week) })
  week.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && !week.parentElement!.querySelector(':focus-visible')) drop(week) })
  week.addEventListener('click', () => pick(week))
}
list.addEventListener('focusin', (e) => { const week = weekAt(e.target); if (week) pick(week) })
list.addEventListener('focusout', (e) => { if (weekAt(e.target) !== weekAt(e.relatedTarget)) drop(weekAt(e.target)) })
document.addEventListener('pointerdown', (e) => { if (!weekAt(e.target)) drop() })

/** The arrow keys go to the nearest tile on that side. */
const WAYS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const stops = [...list.querySelectorAll<HTMLElement>('[data-stop]')]
const middle = (stop: HTMLElement) => { const box = weekAt(stop)!.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2] }
list.addEventListener('keydown', (e) => {
  const from = stops.indexOf(e.target as HTMLElement)
  const way = WAYS[e.key]
  if (from < 0 || (!way && e.key !== 'Home' && e.key !== 'End')) return
  e.preventDefault()
  let to = e.key === 'Home' ? stops[0] : stops.at(-1)!
  if (way) {
    const [x, y] = middle(stops[from])
    const far = (stop: HTMLElement) => {
      const [dx, dy] = middle(stop).map((at, i) => at - [x, y][i])
      const ahead = dx * way[0] + dy * way[1]
      return ahead < 9 ? Infinity : ahead + 3 * Math.abs(dx * way[1] + dy * way[0])
    }
    to = stops.reduce((best, stop) => (far(stop) < far(best) ? stop : best))
    if (far(to) === Infinity) return
  }
  to.focus()
})
list.addEventListener('focusin', (e) => { if (stops.includes(e.target as HTMLElement)) for (const stop of stops) stop.tabIndex = stop === e.target ? 0 : -1 })

/** For a mouse whose wheel only goes up and down. */
const turns = [...document.querySelectorAll<HTMLElement>('#turns button')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')
for (const [i, button] of turns.entries()) button.addEventListener('click', () => list.scrollBy({ left: (i ? 0.8 : -0.8) * list.clientWidth, behavior: calm.matches ? 'instant' : 'smooth' }))
const ends = () => [list.scrollLeft < 2, list.scrollLeft > list.scrollWidth - list.clientWidth - 2].forEach((end, i) => turns[i].setAttribute('aria-disabled', String(end)))
list.addEventListener('scroll', ends, { passive: true })
new ResizeObserver(ends).observe(list)

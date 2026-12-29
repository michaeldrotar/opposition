import { ANOMALIES, type Anomaly } from '../core/anomalies'
import { customOf } from '../core/custom'

/** A match with every anomaly in it, to switch each on and off. Chaos is not among them, because it only picks from the others. */
const $ = <T extends HTMLElement>(i: string) => document.getElementById(i) as T
const { chaos: _, ...rest } = ANOMALIES
const PARTS = Object.entries<Anomaly>(rest)
const on = new Set(PARTS.map(([id]) => id))
const rules = () => customOf(PARTS.filter(([id]) => on.has(id)).map(([, { custom }]) => custom).join(', '))

const court = $('court')
const tiles = $('anomalies')
const hold = $('hold')
const icon = (lines: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${lines}</svg>`
tiles.innerHTML = PARTS.map(([id, { name, icon: lines }]) => `<button data-id="${id}">${icon(lines)}<b>${name}</b></button>`).join('') + '<button data-id="" class="every"></button>'

const paint = () => {
  for (const tile of tiles.querySelectorAll<HTMLElement>('[data-id]:not(.every)')) tile.setAttribute('aria-pressed', String(on.has(tile.dataset.id!)))
  tiles.querySelector('.every')!.textContent = on.size ? 'All off' : 'All on'
  $<HTMLAnchorElement>('these').href = `/play?custom=${encodeURIComponent(rules())}`
}
const say = (name: string, text = '') => { $('about').innerHTML = `<b>${name}</b> ${text}` }
say('Everything is on.', 'Even the AIs have trouble with this one.')
paint()

let live: typeof import('./live') | null = null
let stop = () => {}
let paused = false
tiles.onclick = (e) => {
  const id = (e.target as Element).closest('button')?.dataset.id
  if (id === undefined) return
  if (id) {
    const { name, about } = rest[id as keyof typeof rest]
    if (on.delete(id)) say(`${name} is off.`)
    else {
      on.add(id)
      say(`${name}.`, about)
    }
  } else if (on.size) {
    on.clear()
    say('Everything is off.', 'This is the pure game, as in ranked.')
  } else {
    for (const [id] of PARTS) on.add(id)
    say('Everything is on.', 'Good luck.')
  }
  paint()
  live?.change(rules())
}
hold.onclick = () => {
  live?.pause((paused = !paused))
  hold.textContent = paused ? 'Play match' : 'Pause match'
}
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
hold.hidden = still

/** Without WebGL 2 there is the picture, and nothing to switch. */
const alone = () => {
  live = null
  watch?.disconnect()
  stop()
  $('chaos').classList.add('alone')
}
async function start() {
  try {
    const player = await import('./live')
    if (court.querySelector('.preview')) return
    stop = player.show(court, { custom: rules() }, () => {}, alone, true)
    player.pause(paused)
    live = player
  } catch { alone() }
}
// Starting it holds up the page for a moment, so that comes before anybody scrolls to it. It only moves once it can be seen.
// The weeks can take it away, so ask for it whenever this comes near.
const soon = window.requestIdleCallback ?? setTimeout
const watch = typeof WebGL2RenderingContext === 'undefined' ? null : new IntersectionObserver((all) => { if (all.at(-1)!.isIntersecting && !court.querySelector('.preview')) soon(() => void start()) }, { rootMargin: '100%' })
if (watch) watch.observe(court)
else alone()

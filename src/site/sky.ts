import { LEAGUES, starColor } from '../core/rank'
import { randoms } from '../core/sim'

export interface Placed { name: string; league?: string; you?: boolean }
interface Star extends Placed { x: number; y: number; r: number }

/** No name is wider than this, nor any letter wider than `LETTER`, in type of 14 pixels. */
const WIDEST = 146
const LETTER = 7.6
const TOP = 44

/** Where the stars of a season stand, from the best player to the last: each lower and smaller than the one before, and no name on top of another. `seed` gives every season a sky of its own. */
export function chart(players: Placed[], width: number, seed: number): { stars: Star[]; height: number } {
  const random = randoms(seed)
  const columns = Math.max(2, Math.floor(width / WIDEST))
  const drop = columns < 4 ? 14 : 26
  const stars: Star[] = []
  let y = TOP
  for (let size = 1; stars.length < players.length; size = Math.min(columns, size * 2)) {
    const row = players.slice(stars.length, stars.length + size)
    const cell = width / row.length
    const cells = row.map((_, i) => ({ i, at: random() })).sort((a, b) => a.at - b.at)
    const r = (place: number) => 2.6 + 8.4 * 0.955 ** place
    row.forEach((player, i) => {
      const free = Math.max(0, cell - player.name.length * LETTER)
      stars.push({ ...player, x: (cells[i].i + 0.5) * cell + (random() - 0.5) * free * 0.8, y: y + (i / row.length) * drop, r: r(stars.length) })
    })
    y += drop + 26 + 2.4 * r(stars.length)
  }
  return { stars, height: players.length ? y - 6 : 220 }
}

/** Joins the stars of each rank into a constellation: every star to the closest one above it. */
const lines = (stars: Star[]) => stars.flatMap((s, i) => {
  const near = stars.slice(0, i).filter((o) => o.league === s.league).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
  return near ? [[s, near]] : []
})

function el(tag: string, attributes: Record<string, string | number>, ...inside: (Node | string)[]) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, String(v))
  node.append(...inside)
  return node
}

/** Draws the sky at the width it has on the page, so that the names are always as large as other text. */
export function drawSky(svg: SVGSVGElement, players: Placed[], seed: number) {
  const width = svg.clientWidth
  if (!width) return
  const { stars, height } = chart(players, width, seed)
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  svg.style.height = `${height}px`
  const random = randoms(seed + 1)
  const dust = Array.from({ length: Math.round((width * height) / 3200) }, () => el('circle', { cx: Math.round(random() * width), cy: Math.round(random() * height), r: 0.3 + random() * 0.6, fill: '#cdd9ff', opacity: 0.1 + random() * 0.3 }))
  const glows = LEAGUES.map(({ name, color }) => el('radialGradient', { id: `glow-${name}` }, el('stop', { 'stop-color': color, 'stop-opacity': 0.9 }), el('stop', { offset: 0.35, 'stop-color': color, 'stop-opacity': 0.3 }), el('stop', { offset: 0.65, 'stop-color': color, 'stop-opacity': 0.07 }), el('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0 })))
  svg.replaceChildren(
    el('defs', {}, ...glows),
    ...dust,
    ...lines(stars).map(([a, b]) => el('path', { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, stroke: starColor(a.league) ?? '#fff', opacity: 0.22 })),
    ...stars.map(({ name, league, you, x, y, r }) => el('g', you ? { class: 'yours' } : {},
      el('circle', { cx: x, cy: y, r: r * 3, fill: `url(#glow-${league})` }),
      el('circle', { cx: x, cy: y, r, fill: starColor(league) ?? '#fff' }),
      el('circle', { cx: x, cy: y, r: r * 0.6, fill: '#fff' }),
      ...(you ? [el('circle', { cx: x, cy: y, r: r + 6, fill: 'none', stroke: '#fff', 'stroke-width': 1.5 })] : []),
      el('text', { x, y: y + r + 18, 'text-anchor': 'middle' }, name))),
  )
}

/** Draws it again whenever its width changes. */
export function followWidth(svg: SVGSVGElement, draw: () => void) {
  let width = 0
  new ResizeObserver(() => {
    if (svg.clientWidth === width) return
    width = svg.clientWidth
    draw()
  }).observe(svg)
}

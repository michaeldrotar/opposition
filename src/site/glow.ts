import type { Change } from '../core/custom'

export interface Box { x: number; y: number; w: number; h: number }
/** Always the same number from 0 to 1 for a place. */
const chance = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v) }
/** How far an icon reaches from its middle, however it is turned, with a little air around it. */
const reach = (size: number) => size * 0.56 + 3
export const touches = (box: Box, x: number, y: number, r: number) => x + r > box.x && x - r < box.x + box.w && y + r > box.y && y - r < box.y + box.h

/** Where the icons go on a tile of that size, in pixels: scattered like on a wallpaper, but none of them touches what is in `free`. Some come close to it, so that nobody sees a gap. */
export function scatter(w: number, h: number, seed: number, free: Box[]) {
  const all: { x: number; y: number; size: number; turn: number }[] = []
  const add = (x: number, y: number, size: number, turn: number, room: number) => {
    const r = reach(size)
    if (x < -r || x > w + r || y < -r || y > h + r || free.some((box) => touches(box, x, y, r)) || all.some((other) => Math.hypot(other.x - x, other.y - y) < (other.size + size) * room)) return
    all.push({ x, y, size, turn })
  }
  const step = w / 10
  for (let row = 0; row * step < h + step; row++) for (let col = 0; col < 12; col++) {
    const [f, g, k] = [1, 2, 3].map((i) => chance(col * 7 + row * 13 + seed + i / 7))
    add((col + (row % 2 ? 0.5 : 0) + 0.3 * (g - 0.5)) * step, (row + 0.3 * (k - 0.5)) * step, w * (0.053 + 0.053 * f), (f - 0.5) * 50, 0.4)
  }
  for (const [n, box] of free.entries()) for (let i = 0; i < 160; i++) {
    const [f, g, k] = [1, 2, 3].map((j) => chance(i * 3 + n * 500 + seed + j / 7))
    const size = w * (0.05 + 0.035 * f)
    // Somewhere on the way around it, up to half an icon away.
    const off = reach(size) + size * 0.5 * g * g
    const at = k * 2 * (box.w + box.h + 4 * off)
    const [wide, high] = [box.w + 2 * off, box.h + 2 * off]
    const [x, y] = at < wide ? [at, 0] : at < wide + high ? [wide, at - wide] : at < 2 * wide + high ? [at - wide - high, high] : [0, at - 2 * wide - high]
    add(box.x - off + x, box.y - off + y, size, (g - 0.5) * 50, 0.52)
  }
  return all
}

/** The background of this week: its icons in gold neon, brighter towards the side without text. It fits the tile as it is now. */
export function glow(face: HTMLElement, changes: Change[], seed: number) {
  const place = face.querySelector<HTMLElement>('.glow')
  const at = face.getBoundingClientRect()
  if (!place || !at.width || !changes.length) return
  const inside = ({ x, y, width, height }: DOMRect): Box => ({ x: x - at.x, y: y - at.y, w: width, h: height })
  const free = [...face.querySelectorAll('a, .unfold')].map((el) => inside(el.getBoundingClientRect()))
  // Behind words they are dim.
  const words = [...face.querySelectorAll('time, h4, .about')].flatMap((el) => { const range = document.createRange(); range.selectNodeContents(el); return [...range.getClientRects()].map(inside) })
  const icons = scatter(at.width, at.height, seed, free).map(({ x, y, size, turn }, i) => {
    const { draw, width = 24 } = changes[(i + Math.floor(i / 11)) % changes.length].icon
    const bright = (0.1 + Math.min(0.9, Math.max(0, x / at.width) ** 1.5)) * (words.some((box) => touches(box, x, y, size / 2)) ? 0.45 : 1)
    return `<g opacity="${bright.toFixed(2)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed()}) scale(${(size / Math.max(24, width * 0.9)).toFixed(3)}) translate(${-width / 2} -12)">${draw}</g>`
  }).join('')
  place.innerHTML = `<svg><g id="glow">${icons}</g></svg><svg><use href="#glow"/></svg><svg><use href="#glow"/></svg>`
}

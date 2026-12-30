import type { Change } from '../core/custom'
import { randoms } from '../core/sim'

/** The background of this week: its icons in their own colours, so large and blurred that only their light is left. `seed` places them differently every week. */
export function glowOf(changes: Change[], seed: number) {
  const random = randoms(seed)
  const all = Array.from({ length: 15 }, (_, i) => {
    const { icon: { draw, width = 24, odd } } = changes[i % changes.length]
    // One in each part of a grid, larger and brighter towards the side without text.
    const [x, y] = [((i % 5) + 0.15 + 0.7 * random()) * 20, (Math.floor(i / 5) + 0.15 + 0.7 * random()) * 20]
    const size = 20 + 0.16 * x + 10 * random()
    return `<g${odd ? ' class="odd"' : ''} opacity="${(0.06 + 0.007 * x).toFixed(2)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${Math.round(random() * 60 - 30)}) scale(${(size / 24).toFixed(2)}) translate(${-width / 2} -12)">${draw}</g>`
  }).join('')
  const layer = `<svg viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice">${all}</svg>`
  return `<div class="glow" aria-hidden="true">${layer}${layer}</div>`
}

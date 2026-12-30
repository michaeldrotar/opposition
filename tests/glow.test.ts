import { expect, test } from 'vitest'
import { scatter, type Box } from '../src/site/glow'

/** How much air there is between a button and an icon, whose lines reach half its size from its middle. */
const air = ({ x, y, w, h }: Box, icon: { x: number; y: number; size: number }) =>
  Math.hypot(Math.max(x - icon.x, 0, icon.x - x - w), Math.max(y - icon.y, 0, icon.y - y - h)) - icon.size / 2

test.each([[632, 380, { x: 475, y: 316, w: 137, h: 46 }], [338, 262, { x: 218, y: 212, w: 107, h: 36 }]])('on a tile %i wide, icons come close to the button on every week, but never touch it', (w, h, button) => {
  for (let seed = 2900; seed < 3000; seed++) {
    const all = scatter(w, h, seed, [button]).map((icon) => air(button, icon))
    expect(Math.min(...all)).toBeGreaterThan(0)
    expect(all.filter((far) => far < 16).length).toBeGreaterThan(1)
  }
})

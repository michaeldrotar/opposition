import { DRIFTS, depthOf, MOON, randoms, W, type Match } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, near, TAU } from '../scenes/fx'
import { calm } from './fireworks'

/** Turns a place on the court into one on the screen. */
export type Place = (x: number, y: number) => number

const FLAKE: RGB = [0.62, 0.8, 1]
/** Where the clumps of snow lie on a court that is full of it, and what makes each different. */
const dice = randoms(5)
const CLUMPS = Array.from({ length: 1300 }, () => [0.01 + 0.98 * dice(), 0.01 + 0.98 * dice(), dice(), dice()])
const FIRE: RGB = [1, 0.46, 0.14]
const PALE: RGB = [1, 0.78, 0.5]
/** A number from 0 to 1 that is always the same for `n`. */
const spot = (n: number) => (n * 0.618034) % 1

/** What an event puts on the court. */
export class Skies {
  /** How deep the snow looks. It gives way over a moment. */
  private depth: number[] = []

  clear() { this.depth = [] }

  update(m: Match, dt: number) {
    const { snow } = m.sky
    if (!snow) this.depth = []
    else this.depth = snow.cleared.map((_, i) => { const to = depthOf(snow, i); return near(this.depth[i] ?? to, to, 9, dt) })
  }

  /** Behind everything else, so that the ball leaves a dark track in it. It is thickest where it slows a ball the most. */
  snow(g: Gfx, X: Place, Y: Place) {
    const { cols, rows, size } = DRIFTS
    const at = (col: number, row: number) => this.depth[clamp(row, 0, rows - 1) * cols + clamp(col, 0, cols - 1)]
    if (this.depth.length) for (const [along, across, late, big] of CLUMPS) {
      const [u, v] = [along * cols, across * rows]
      // Between the squares the depth goes from one to the next.
      const [col, row] = [Math.floor(u - 0.5), Math.floor(v - 0.5)]
      const [p, q] = [u - 0.5 - col, v - 0.5 - row]
      const depth = (at(col, row) * (1 - p) + at(col + 1, row) * p) * (1 - q) + (at(col, row + 1) * (1 - p) + at(col + 1, row + 1) * p) * q
      // The deeper it is, the more of them there are.
      const lies = clamp((depth - 0.75 * late) * 4)
      if (!lies) continue
      const deep = ease(clamp((depth - 0.25) / 0.75))
      const [x, y] = [-1 + u * size, -W + v * size]
      g.disc(X(x, y), Y(x, y), 0.0012 + 0.0024 * big * big, FLAKE, (0.1 + 0.16 * deep) * lies, 0.04 + 0.05 * late, 0.25 + 0.45 * deep)
    }
    if (!this.depth.length || calm?.matches) return
    for (let i = 0; i < 40; i++) {
      const x = spot(i) * 1.96 - 0.98 + 0.02 * Math.sin(g.t * 0.8 + i)
      const q = (i * 0.381966 + g.t * (0.035 + (i % 5) * 0.008)) % 1
      const y = q * 1.16 - 0.58
      g.disc(X(x, y), Y(x, y), 0.002 + (i % 3) * 0.0006, FLAKE, 0.5 * Math.sin(q * Math.PI))
    }
  }

  /** In front of the balls and power-ups. `through`: this player has a Lantern, and can see what is behind it. */
  moon(g: Gfx, x: number, y: number, through: boolean) {
    const t = calm?.matches ? 0 : g.t
    g.ring(x, y, MOON, 0.004, FIRE, 0.8, 0.13, 0.6)
    for (let i = 0; i < 72; i++) {
      const a = (i * TAU) / 72 + 0.04 * Math.sin(t * 0.7 + i * 2.3)
      const r = MOON + 0.012 + 0.06 * spot(i * 5) ** 2 * (1 + 0.35 * Math.sin(t * 1.3 + i * 1.7))
      g.strip(x + Math.cos(a) * MOON, y + Math.sin(a) * MOON, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.003, FIRE, 0.16, 0.03, 0.4)
    }
    g.disc(x, y, MOON, [0, 0, 0], 1, 0, 0, through ? 0.45 : 1)
    g.ring(x, y, MOON, 0.0022, PALE, 0.9)
  }
}

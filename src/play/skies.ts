import { DRIFTS, depthOf, MOON, randoms, SUN, W, type Match } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, mix, near, TAU } from '../scenes/fx'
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
  /** What shines through the moon, and for how many seconds already. */
  private flares: { x: number; y: number; c: RGB; t: number }[] = []

  clear() {
    this.depth = []
    this.flares = []
  }

  update(m: Match, dt: number) {
    for (const f of this.flares) f.t += dt
    this.flares = this.flares.filter((f) => f.t < 1.2)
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

  /** Something happened behind the moon, so bright that it shines through. */
  flare(x: number, y: number, c: RGB) { this.flares.push({ x, y, c, t: 0 }) }

  /** In front of whatever it hides: the sun, which that is seen through, and the moon where it covers the sun. The more it covers, the longer the sun's flames are. */
  eclipse(g: Gfx, X: Place, Y: Place, moon: number) {
    const t = calm?.matches ? 0 : g.t
    const cover = 1 - clamp((Math.abs(moon) - MOON + SUN) / (2 * SUN))
    g.disc(0, 0, SUN, FIRE, 0.075)
    g.ring(0, 0, SUN, 0.003, FIRE, 0.8, 0.12, 0.35 + 0.35 * cover)
    for (let i = 0; i < 120; i++) {
      const a = (i * TAU) / 120 + 0.03 * Math.sin(t * 0.7 + i * 2.3)
      const r = SUN + 0.01 + (0.03 + 0.09 * cover) * (0.25 + spot(i * 5) ** 2) * (1 + 0.35 * Math.sin(t * 1.3 + i * 1.7))
      g.strip(Math.cos(a) * SUN, Math.sin(a) * SUN, Math.cos(a) * r, Math.sin(a) * r, 0.003, FIRE, 0.1 + 0.08 * cover, 0.03, 0.4)
    }
    const [x, y] = [X(0, moon), Y(0, moon)]
    if (cover) {
      // Nothing shows through it, however dim the court is drawn.
      const { alpha } = g
      g.alpha = 1
      g.lens(0, 0, SUN, x, y, MOON, [0, 0, 0], 1, 0, 0, 0, 1)
      g.alpha = alpha
      g.lens(0, 0, SUN, x, y, MOON, PALE, 0.75, 0.0018)
    }
    for (const { x, y, c, t } of this.flares) {
      const a = ease(clamp(t / 0.1)) * (1 - ease(clamp((t - 0.1) / 1.1)))
      g.disc(X(x, y), Y(x, y), 0.03, mix(c, [1, 1, 1], 0.3), 1.2 * a, 0.36, 0.6)
      g.ring(0, 0, SUN, 0.004, c, a, 0.14, 0.7)
    }
  }
}

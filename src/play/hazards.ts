import { FACE, randoms, W, WHIRL, whirlOf, ZONE, zonesOf, type Match } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, mix, TAU } from '../scenes/fx'
import { calm } from './fireworks'
import type { Place } from './skies'

type Point = { x: number; y: number }
/** How much light falls on a spot. */
type Light = (x: number, y: number) => number
const WHITE: RGB = [1, 1, 1]
const TIME: RGB = [0.16, 0.78, 0.86]
const WIND: RGB = [0.72, 0.66, 1]
const EMBER: RGB = [1, 0.42, 0.08]
const GOLD: RGB = [1, 0.8, 0.3]
const ARMS = 5
/** The cells of a shield, from one wall to the other. */
const CELLS = 23
const CELL = (2 * W) / CELLS
/** What floats in a slow zone: how far from the middle, at what angle, and what makes each different. */
const dice = randoms(11)
const MOTES = Array.from({ length: 34 }, () => [Math.sqrt(dice()) * 0.92, dice() * TAU, dice()])

/** What anomalies put on the court. */
export class Hazards {
  private broken: { side: number; y: number; t: number; c: RGB }[] = []

  clear() { this.broken = [] }
  /** A shield stopped a ball. */
  shatter(side: number, y: number, c: RGB) { this.broken.push({ side, y, t: 0, c }) }
  update(dt: number) {
    for (const s of this.broken) s.t += dt
    this.broken = this.broken.filter((s) => s.t < 0.9)
  }

  /** Behind the balls. Whatever bends or slows a ball can be seen in the dark as well. */
  draw(g: Gfx, X: Place, Y: Place, m: Match, k: number, light: Light) {
    const seen = (x: number, y: number) => Math.max(0.45, light(x, y))
    const ahead = m.wait > 0 || m.winner !== null ? 0 : k - 1
    for (const { x, y } of zonesOf(m.sky.drift, ahead)) this.zone(g, X, Y, x, y, seen(x, y))
    const whirl = whirlOf(m.sky.drift, ahead)
    if (whirl) this.whirl(g, X, Y, whirl.x, whirl.y, whirl.turn, seen(whirl.x, whirl.y))
  }

  /** Thick air, in which everything hangs still. */
  private zone(g: Gfx, X: Place, Y: Place, x: number, y: number, a: number) {
    const t = calm?.matches ? 0 : g.t
    const [u, v] = [X(x, y), Y(x, y)]
    g.disc(u, v, ZONE * 0.9, TIME, 0.075 * a, 0.05, 0.6)
    g.disc(u, v, ZONE * 0.5, TIME, 0.05 * a, 0.09, 0.8)
    // Slow waves on their way in.
    for (const n of [0, 1, 2]) {
      const q = (t * 0.11 + n / 3) % 1
      g.ring(u, v, ZONE * (1 - 0.8 * q), 0.0009, TIME, 0.3 * a * Math.sin(q * Math.PI))
    }
    g.ring(u, v, ZONE, 0.0016, TIME, 0.75 * a, 0.035, 0.45)
    for (let i = 0; i < 24; i++) g.arc(u, v, ZONE - 0.009, 0.0011, (i * TAU) / 24 + t * 0.05, i % 6 ? 0.012 : 0.09, TIME, 0.75 * a)
    for (const [r, at, size] of MOTES) {
      const angle = at + t * 0.07 * (1.2 - r)
      g.disc(u + Math.cos(angle) * r * ZONE, v + Math.sin(angle) * r * ZONE, 0.0013 + 0.0018 * size, mix(TIME, WHITE, 0.4 * size), (0.3 + 0.35 * Math.sin(t * 0.9 + size * 40) ** 2) * a, 0.012, 0.5)
    }
  }

  /** It turns the way that it throws a ball. */
  private whirl(g: Gfx, X: Place, Y: Place, x: number, y: number, turn: number, a: number) {
    const t = calm?.matches ? 0 : g.t
    const [u, v] = [X(x, y), Y(x, y)]
    const out = WHIRL * 1.12
    g.disc(u, v, 0.02, WIND, 0.32 * a, WHIRL * 1.25, 0.55)
    const steps = 15
    for (let arm = 0; arm < ARMS; arm++) {
      let [px, py] = [u, v]
      for (let i = 0; i <= steps; i++) {
        const q = i / steps
        const r = 0.012 + (out - 0.012) * q
        // The arms trail behind the turn.
        const angle = turn * (t * 3.1 + (arm * TAU) / ARMS - 2.9 * Math.sqrt(q))
        const [nx, ny] = [u + Math.cos(angle) * r, v + Math.sin(angle) * r]
        if (i) g.strip(px, py, nx, ny, 0.0042 * (1 - q) + 0.0009, mix(WHITE, WIND, 0.3 + 0.7 * q), 0.85 * a * (1 - q) ** 0.6 + 0.04, 0.02, 0.35)
        ;[px, py] = [nx, ny]
      }
    }
    // What it has picked up, faster towards the middle.
    for (let i = 0; i < 22; i++) {
      const q = 0.3 + 0.85 * ((i * 0.618034) % 1)
      const angle = turn * (t * (2.6 / q) + i * 2.4)
      g.arc(u, v, WHIRL * q, 0.0011, angle, -turn * 0.32, mix(WIND, WHITE, 0.4), 0.55 * a * (1.2 - q), 0.01, 0.4)
    }
    // Heads on the edge show the way as well when nothing moves.
    for (let i = 0; i < 3; i++) {
      const angle = turn * (t * 1.1 + (i * TAU) / 3)
      const tip = angle + turn * 0.2
      const [hx, hy] = [u + Math.cos(tip) * out, v + Math.sin(tip) * out]
      g.arc(u, v, out, 0.0014, angle - turn * 0.75, turn * 0.92, WIND, 0.6 * a)
      for (const side of [-1, 1]) g.line(hx, hy, u + Math.cos(angle) * (out + side * 0.016), v + Math.sin(angle) * (out + side * 0.016), 0.0016, WIND, 0.8 * a)
    }
  }

  /** A wall of cells behind each paddle that still has one, in its colour. */
  shields(g: Gfx, X: Place, Y: Place, m: Match, colors: RGB[], light: Light) {
    const t = calm?.matches ? 0 : g.t
    const at = FACE + 0.142
    const cell = (side: number, i: number, c: RGB, a: number, grow = 1, out = 0) => {
      const y = -W + (i + 0.5) * CELL
      const x = side * (at + out + (i % 2 ? 0.01 : -0.01))
      g.poly(X(x, y), Y(x, y), CELL * 0.56 * grow, 6, Math.PI / 6, c, a, 0.0013, 0.02, 0.5)
      return [x, y]
    }
    m.p.forEach((p, i) => {
      if (!p.shield) return
      const side = i ? 1 : -1
      const c = colors[i]
      g.line(X(side * (at - 0.026), -W), Y(side * (at - 0.026), -W), X(side * (at - 0.026), W), Y(side * (at - 0.026), W), 0.0016, c, 0.55 * Math.max(0.45, light(side, 0)), 0.045, 0.5)
      for (let n = 0; n < CELLS; n++) {
        const y = -W + (n + 0.5) * CELL
        cell(side, n, c, (0.42 + 0.2 * Math.sin(t * 1.6 - Math.abs(n - CELLS / 2) * 0.55)) * Math.max(0.45, light(side, y)))
      }
    })
    // It breaks from where the ball was.
    for (const { side, y, t, c } of this.broken) for (let n = 0; n < CELLS; n++) {
      const far = Math.abs(-W + (n + 0.5) * CELL - y)
      const q = clamp((t - far * 0.35) / 0.45)
      const still = !!calm?.matches
      cell(side, n, mix(c, WHITE, (1 - q) * Math.exp(-far * 5)), (1 - ease(q)) * (0.5 + 0.9 * Math.exp(-far * 6)), still ? 1 : 1 - 0.7 * q, still ? 0 : 0.03 * q)
    }
  }

  /** Flames behind a ball that has got faster. `hot` goes from 0 to 1. */
  heat(g: Gfx, pts: Point[], r: number, hot: number, a: number) {
    const last = pts.at(-1)
    if (!last || hot < 0.03) return
    const t = calm?.matches ? 0 : g.t
    const k = hot ** 0.6
    g.disc(last.x, last.y, r * (1 + 0.6 * k), EMBER, 0.8 * k * a, 0.05 + 0.07 * k, 1)
    // The hotter, the longer they are.
    const from = Math.max(1, Math.round((pts.length - 1) * (0.7 - 0.7 * k)))
    const tongue = (i: number, side: number) => {
      const [p, q] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1
      const back = (pts.length - 1 - i) / (pts.length - from)
      const wide = side * (r * 0.95 + 0.026 * k * Math.sin(back * Math.PI * 0.8) * (0.75 + 0.35 * Math.sin(back * 13 - t * 23 + side))) * (1 - back ** 2)
      return [pts[i].x - ((q.y - p.y) / d) * wide, pts[i].y + ((q.x - p.x) / d) * wide]
    }
    for (let i = from; i < pts.length; i++) {
      const near = (i - from + 1) / (pts.length - from)
      g.strip(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, r * (0.5 + 0.7 * near), EMBER, 0.34 * k * a * near, 0.03, 0.7)
      for (const side of [-1, 1]) {
        const [[x0, y0], [x1, y1]] = [tongue(i - 1, side), tongue(i, side)]
        g.strip(x0, y0, x1, y1, 0.0011 + 0.0016 * near, mix(EMBER, GOLD, near), 0.75 * k * a * near, 0.014, 0.6)
      }
    }
  }
}

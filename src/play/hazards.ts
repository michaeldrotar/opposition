import { FACE, randoms, W, WHIRL, whirlOf, ZONE, zonesOf, type Match } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { aged, clamp, ease, lerp, links, mix, polar, sideways, still, TAU, WHITE, type Point } from '../scenes/fx'

/** How much light falls on a spot. */
type Light = (x: number, y: number) => number
const TIME: RGB = [0.16, 0.78, 0.86]
const WIND: RGB = [0.72, 0.66, 1]
const EMBER: RGB = [1, 0.42, 0.08]
const GOLD: RGB = [1, 0.8, 0.3]
const ARMS = 5
/** The cells of a shield, from one wall to the other. */
const CELLS = Array.from({ length: 23 }, (_, i) => -W + ((i + 0.5) * 2 * W) / 23)
/** What floats in a slow zone: how far from the middle, at what angle, and what makes each different. */
const dice = randoms(11)
const MOTES = Array.from({ length: 34 }, () => [Math.sqrt(dice()) * 0.92, dice() * TAU, dice()])

/** What anomalies put on the court. */
export class Hazards {
  private broken: { side: number; y: number; t: number; c: RGB }[] = []

  /** A shield stopped a ball. */
  shatter(side: number, y: number, c: RGB) { this.broken.push({ side, y, t: 0, c }) }
  update(dt: number) { this.broken = aged(this.broken, dt, 0.9) }

  /** Behind the balls. Whatever bends or slows a ball can be seen in the dark as well. */
  draw(g: Gfx, m: Match, k: number, light: Light) {
    const seen = ({ x, y }: Point) => Math.max(0.45, light(x, y))
    const ahead = m.wait > 0 || m.winner !== null ? 0 : k - 1
    for (const zone of zonesOf(m.sky.drift, ahead)) this.zone(g, ...g.at(zone.x, zone.y), seen(zone))
    const whirl = whirlOf(m.sky.drift, ahead)
    if (whirl) this.whirl(g, ...g.at(whirl.x, whirl.y), whirl.turn, seen(whirl))
  }

  /** Thick air, in which everything hangs still. */
  private zone(g: Gfx, x: number, y: number, a: number) {
    const t = g.time
    g.disc(x, y, ZONE * 0.9, TIME, 0.075 * a, 0.05, 0.6)
    g.disc(x, y, ZONE * 0.5, TIME, 0.05 * a, 0.09, 0.8)
    // Slow waves on their way in.
    for (const n of [0, 1, 2]) {
      const q = (t * 0.11 + n / 3) % 1
      g.ring(x, y, ZONE * (1 - 0.8 * q), 0.0009, TIME, 0.3 * a * Math.sin(q * Math.PI))
    }
    g.ring(x, y, ZONE, 0.0016, TIME, 0.75 * a, 0.035, 0.45)
    for (let i = 0; i < 24; i++) g.arc(x, y, ZONE - 0.009, 0.0011, (i * TAU) / 24 + t * 0.05, i % 6 ? 0.012 : 0.09, TIME, 0.75 * a)
    for (const [r, at, size] of MOTES)
      g.disc(...polar(x, y, at + t * 0.07 * (1.2 - r), r * ZONE), 0.0013 + 0.0018 * size, mix(TIME, WHITE, 0.4 * size), (0.3 + 0.35 * Math.sin(t * 0.9 + size * 40) ** 2) * a, 0.012, 0.5)
  }

  /** It turns the way that it throws a ball. */
  private whirl(g: Gfx, x: number, y: number, turn: number, a: number) {
    const t = g.time
    const out = WHIRL * 1.12
    g.disc(x, y, 0.02, WIND, 0.32 * a, WHIRL * 1.25, 0.55)
    const steps = 15
    for (let arm = 0; arm < ARMS; arm++) {
      // The arms trail behind the turn.
      const line = Array.from({ length: steps + 1 }, (_, i) => polar(x, y, turn * (t * 3.1 + (arm * TAU) / ARMS - 2.9 * Math.sqrt(i / steps)), lerp(0.012, out, i / steps)))
      links(line, (from, to, i) => {
        const q = i / steps
        g.strip(...from, ...to, 0.0042 * (1 - q) + 0.0009, mix(WHITE, WIND, 0.3 + 0.7 * q), 0.85 * a * (1 - q) ** 0.6 + 0.04, 0.02, 0.35)
      })
    }
    // What it has picked up, faster towards the middle.
    for (let i = 0; i < 22; i++) {
      const q = 0.3 + 0.85 * ((i * 0.618034) % 1)
      g.arc(x, y, WHIRL * q, 0.0011, turn * (t * (2.6 / q) + i * 2.4), -turn * 0.32, mix(WIND, WHITE, 0.4), 0.55 * a * (1.2 - q), 0.01, 0.4)
    }
    // Heads on the edge show the way as well when nothing moves.
    for (let i = 0; i < 3; i++) {
      const angle = turn * (t * 1.1 + (i * TAU) / 3)
      g.arc(x, y, out, 0.0014, angle - turn * 0.75, turn * 0.92, WIND, 0.6 * a)
      for (const side of [-1, 1]) g.line(...polar(x, y, angle + turn * 0.2, out), ...polar(x, y, angle, out + side * 0.016), 0.0016, WIND, 0.8 * a)
    }
  }

  /** A wall of cells behind each paddle that still has one, in its colour. */
  shields(g: Gfx, m: Match, colors: RGB[], light: Light) {
    const at = FACE + 0.142
    const cell = (side: number, i: number, c: RGB, a: number, grow = 1, out = 0) =>
      g.poly(...g.at(side * (at + out + (i % 2 ? 0.01 : -0.01)), CELLS[i]), ((2 * W) / CELLS.length) * 0.56 * grow, 6, Math.PI / 6, c, a, 0.0013, 0.02, 0.5)
    m.p.forEach((p, i) => {
      if (!p.shield) return
      const side = i ? 1 : -1
      const edge = side * (at - 0.026)
      g.court.line(edge, -W, edge, W, 0.0016, colors[i], 0.55 * Math.max(0.45, light(side, 0)), 0.045, 0.5)
      CELLS.forEach((y, n) => cell(side, n, colors[i], (0.42 + 0.2 * Math.sin(g.time * 1.6 - Math.abs(n - CELLS.length / 2) * 0.55)) * Math.max(0.45, light(side, y))))
    })
    // It breaks from where the ball was.
    for (const { side, y, t, c } of this.broken) CELLS.forEach((at, n) => {
      const far = Math.abs(at - y)
      const q = clamp((t - far * 0.35) / 0.45)
      const moved = still() ? 0 : q
      cell(side, n, mix(c, WHITE, (1 - q) * Math.exp(-far * 5)), (1 - ease(q)) * (0.5 + 0.9 * Math.exp(-far * 6)), 1 - 0.7 * moved, 0.03 * moved)
    })
  }

  /** Flames behind a ball that has got faster. `hot` goes from 0 to 1. */
  heat(g: Gfx, pts: Point[], r: number, hot: number, a: number) {
    const last = pts.at(-1)
    if (!last || hot < 0.03) return
    const k = hot ** 0.6
    g.disc(last.x, last.y, r * (1 + 0.6 * k), EMBER, 0.8 * k * a, 0.05 + 0.07 * k, 1)
    // The hotter, the longer they are.
    const from = Math.max(1, Math.round((pts.length - 1) * (0.7 - 0.7 * k)))
    const flames = pts.slice(from - 1)
    links(flames, (p, q, i) => g.strip(p.x, p.y, q.x, q.y, r * (0.5 + 0.7 * (i / (flames.length - 1))), EMBER, 0.34 * k * a * (i / (flames.length - 1)), 0.03, 0.7))
    for (const side of [-1, 1]) {
      const edge = flames.map(({ x, y }, i) => {
        const back = 1 - i / (flames.length - 1)
        const wide = side * (r * 0.95 + 0.026 * k * Math.sin(back * Math.PI * 0.8) * (0.75 + 0.35 * Math.sin(back * 13 - g.time * 23 + side))) * (1 - back ** 2)
        const out = sideways(pts[Math.max(0, from - 2 + i)], pts[Math.min(pts.length - 1, from + i)])
        return { x: x + out.x * wide, y: y + out.y * wide }
      })
      links(edge, (p, q, i) => { const near = i / (flames.length - 1); g.strip(p.x, p.y, q.x, q.y, 0.0011 + 0.0016 * near, mix(EMBER, GOLD, near), 0.75 * k * a * near, 0.014, 0.6) })
    }
  }
}

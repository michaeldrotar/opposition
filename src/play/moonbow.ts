import { W, type Match, type Star } from '../core/sim'
import { along, BOW, endsOf } from '../core/moonbow'
import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, light, mix, TAU } from '../scenes/fx'
import { calm } from './fireworks'
import type { Place } from './skies'

type Point = { x: number; y: number }
/** From the inside to the outside, as in the sky. */
const RAINBOW = ['#8f5bff', '#4f6bff', '#28b8ff', '#2fe08a', '#d9ee3f', '#ffa62e', '#ff4a3d'].map(light)
const WHITE: RGB = [1, 1, 1]
const BAND = 0.0056
const STEPS = 44
/** Drops of water that catch the light: how far along, on which colour, and what makes each different. */
const DROPS = Array.from({ length: 60 }, (_, i) => [(i * 0.618034) % 1, (i * 0.381966 * 7) % 7, (i * 0.7548777) % 1])
/** The colour that a ball rides on, which shows how it will leave. */
export const laneOf = (lane: number) => RAINBOW[Math.round(3 - 3 * clamp(lane, -1, 1))]

/** The rainbow on the court, and what shows of the shots that ride on it. */
export class Moonbow {
  /** The last rides: on which colour, from which end and how long ago. */
  private rides: { lane: number; from: 0 | 1; t: number }[] = []

  clear() { this.rides = [] }
  board(x: number, lane: number) { this.rides.push({ lane, from: x > 0 ? 1 : 0, t: 0 }) }
  update(dt: number) {
    for (const r of this.rides) r.t += dt
    this.rides = this.rides.filter((r) => r.t < 1.2)
  }

  /** Behind the balls, and faint enough between its ends to see them through it. */
  draw(g: Gfx, X: Place, Y: Place, m: Match, k: number) {
    const { bow } = m.sky
    if (!bow) return
    const t = calm?.matches ? 0 : g.t
    const ends = endsOf(bow, m.wait > 0 || m.winner !== null ? 0 : k - 1)
    const at = Array.from({ length: STEPS + 1 }, (_, i) => { const { x, y } = along(ends, 1, i / STEPS); return { x: X(x, y), y: Y(x, y) } })
    /** Out from the middle of the rainbow. */
    const out = at.map((_, i) => {
      const [p, q] = [at[Math.max(0, i - 1)], at[Math.min(STEPS, i + 1)]]
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1
      return { x: (q.y - p.y) / d, y: -(q.x - p.x) / d }
    })
    /** The rings are open, so it ends at them. */
    const free = at.map((p) => ends.every((e) => Math.hypot(p.x - X(e.x, e.y), p.y - Y(e.x, e.y)) > BOW * 0.72))
    const spot = (i: number, off: number) => [at[i].x + out[i].x * off, at[i].y + out[i].y * off] as const
    RAINBOW.forEach((c, n) => {
      const lane = this.rides.filter((r) => laneOf(r.lane) === c)
      for (let i = 1; i <= STEPS; i++) {
        if (!free[i] || !free[i - 1]) continue
        // It is brighter towards its ends, and a colour lights up where a ball has just been on it.
        const q = i / STEPS
        const lit = Math.max(0, ...lane.map((r) => { const since = r.t - 0.32 * (r.from ? 1 - q : q); return since < 0 ? 0 : (1 - since / 0.9) }))
        const a = 0.2 + 0.2 * Math.abs(2 * q - 1) ** 2 + 0.75 * clamp(lit)
        g.strip(...spot(i - 1, (n - 3) * BAND), ...spot(i, (n - 3) * BAND), 0.0029, c, a, lit > 0 ? 0.02 : 0, 0.4)
        // The second one further out, with its colours the other way round.
        if (n % 2 === 0) g.strip(...spot(i - 1, 0.075 - (n - 3) * BAND), ...spot(i, 0.075 - (n - 3) * BAND), 0.0045, c, 0.035 * Math.sin(q * Math.PI))
      }
    })
    for (const [q, n, odd] of DROPS) {
      const i = Math.round(((q + t * 0.012) % 1) * STEPS)
      if (!free[i]) continue
      g.disc(...spot(i, (n - 3) * BAND), 0.001 + 0.0012 * odd, WHITE, 0.15 + 0.35 * Math.sin(t * 0.9 + odd * 40) ** 2, 0.01, 0.35)
    }
    ends.forEach((end, i) => this.end(g, X(end.x, end.y), Y(end.x, end.y), Math.max(0, ...this.rides.map((r) => { const since = r.t - (r.from === i ? 0 : 0.32); return since < 0 ? 0 : ease(clamp(since * 9)) * Math.exp(-since * 3) }))))
  }

  /** A ring that is a whole rainbow, as big as what it catches. */
  private end(g: Gfx, u: number, v: number, lit: number) {
    g.disc(u, v, BOW * 0.72, [0.3, 0.75, 0.62], 0.07 + 0.22 * lit, 0.03, 0.4)
    RAINBOW.forEach((c, n) => g.ring(u, v, BOW - 0.036 + n * BAND, 0.0031, c, 0.6 + 0.4 * lit, n === 3 ? 0.05 : 0, 0.28 + 0.4 * lit))
  }
}

/** A ball that has been on the rainbow, in its colour to the end of its flight, with a star of light around it. `pts` are where it has been. */
export function ridden(g: Gfx, pts: Point[], x: number, y: number, r: number, c: RGB, a: number) {
  const t = calm?.matches ? 0.5 : g.t
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]]
    const n = i / pts.length
    g.strip(p.x, p.y, q.x, q.y, r * 0.85 * n, c, a * n * n, 0.014, 0.4, 0.7)
  }
  g.disc(x, y, r * 1.25, c, a, 0.08, 0.8, 1)
  g.disc(x, y, r * 0.75, mix(c, WHITE, 0.7), a)
  for (const [turn, long] of [[0, 3.1], [Math.PI / 4, 2]]) for (let i = 0; i < 4; i++) {
    const angle = t * 0.9 + turn + (i * TAU) / 4
    const [u, v] = [Math.cos(angle) * r, Math.sin(angle) * r]
    g.line(x + u * 1.4, y + v * 1.4, x + u * long, y + v * long, 0.0016, c, 0.8 * a, 0.01, 0.4)
  }
}

/** The reward: a small rainbow that stands on the wall where one of the player’s own shots has touched it. */
export class Bounces {
  private list: (Star & { t: number })[] = []

  clear() { this.list = [] }
  add(x: number, y: number) { this.list = [...this.list, { x, y: Math.sign(y) * (W - 0.004), t: 0 }].slice(-5) }
  update(dt: number) {
    for (const b of this.list) b.t += dt
    this.list = this.list.filter((b) => b.t < 1.5)
  }
  draw(g: Gfx, X: Place, Y: Place) {
    for (const { x, y, t } of this.list) {
      const still = !!calm?.matches
      const a = (1 - ease(clamp((t - 0.7) / 0.8))) * (still ? ease(clamp(t * 4)) : 1)
      // Its feet are on the wall, which is on the left and right of an upright court. It opens from its top.
      const up = -Math.sign(y)
      const top = Math.atan2(Y(0, up), X(0, up))
      RAINBOW.forEach((c, n) => {
        const open = still ? 1 : 1 - (1 - clamp((t - (6 - n) * 0.025) / 0.42)) ** 3
        if (open > 0.01) g.arc(X(x, y), Y(x, y), 0.055 + n * 0.0095 * (0.5 + 0.5 * open), 0.0036, top - (Math.PI / 2) * open, Math.PI * open, c, 0.62 * a, n === 3 ? 0.05 : 0.012, 0.3)
      })
    }
  }
}

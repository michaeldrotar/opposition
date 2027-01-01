import type { Sound } from '../audio/sound'
import { BIG } from '../core/snowball'
import type { Ball, Match } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { aged, clamp, mix, Particles, polar, spread, still, type Point } from '../scenes/fx'

const SHADE: RGB = [0.13, 0.24, 0.46]
const BODY: RGB = [0.5, 0.66, 0.92]
const LIT: RGB = [0.95, 1.04, 1.16]
const POWDER: RGB = [0.7, 0.85, 1]
/** Places all over a ball, where it has dents and lumps. */
const BUMPS = Array.from({ length: 34 }, (_, i) => {
  const z = 1 - (2 * i + 1) / 34
  const [x, y] = polar(0, 0, i * 2.4, Math.sqrt(1 - z * z))
  return { x, y, z, big: 0.13 + 0.12 * spread(i), dent: i % 3 === 0 }
})

/** The snow of First snow that sticks to a ball: it rolls along, throws up powder, and bursts when it is hit with a boost. */
export class Snowball {
  private powder = new Particles(500)
  /** How far each ball has rolled, and how big it was. */
  private rolls = new Map<number, { far: number; r: number }>()
  private chunks: (Point & { vx: number; vy: number; r: number; t: number })[] = []
  private puffs: (Point & { r: number; t: number })[] = []

  /** `size`: how much snow there was on it, from 0 to 1. `away`: the angle at which it flies off. */
  burst(x: number, y: number, size: number, away: number, s: Sound | null, pan: number) {
    this.puffs.push({ x, y, r: 0.05 + 0.1 * size, t: 0 })
    this.powder.burst(x, y, 30 + 110 * size, 0.5 + 0.6 * size, 0.0035, POWDER, 1.1, away - 1.5, 3)
    for (let i = 0; i < 5 + 24 * size; i++) {
      const [vx, vy] = polar(0, 0, away + (Math.random() - 0.5) * 2.6, (0.25 + Math.random()) * (0.7 + 1.1 * size))
      this.chunks.push({ x, y, vx, vy, r: (0.005 + 0.017 * Math.random() ** 2) * (0.5 + 0.5 * size), t: 0 })
    }
    if (!s) return
    s.hush({ vol: 0.35 + 0.5 * size, pan, dur: 0.35 + 0.4 * size, from: 2600, to: 500 })
    s.thud(0.25 + 0.3 * size)
  }

  update(g: Gfx, m: Match, dt: number) {
    this.powder.update(dt)
    this.puffs = aged(this.puffs, dt, 0.6)
    this.chunks = aged(this.chunks, dt, 1)
    for (const p of this.chunks) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      const k = Math.exp(-3.2 * dt)
      p.vx *= k
      p.vy *= k
    }
    if (!m.terms.snow || !dt) return
    for (const id of this.rolls.keys()) if (!m.balls.some((b) => b.id === id)) this.rolls.delete(id)
    if (m.wait > 0) return
    for (const b of m.balls) {
      const size = 0.0135 + b.r
      const last = this.rolls.get(b.id) ?? { far: 0, r: b.r }
      this.rolls.set(b.id, { far: last.far + (Math.hypot(b.x - b.px, b.y - b.py) * dt * 60) / size, r: b.r })
      // What doesn't stick flies up to both sides.
      const thrown = (b.r - last.r) * 1800
      for (let i = 0; i < Math.floor(thrown + Math.random()); i++) {
        const side = Math.random() < 0.5 ? 1 : -1
        const k = 0.5 + Math.random()
        this.powder.add(...g.at(b.x - b.dy * side * size * 0.8, b.y + b.dx * side * size * 0.8), ...g.at((b.dx * 0.1 - b.dy * side * 0.16) * k, (b.dy * 0.1 + b.dx * side * 0.16) * k), 0.0014 + 0.0016 * Math.random(), POWDER, 0.5 + 0.4 * Math.random(), 3)
      }
    }
  }

  /** The powder in the air and on its way down. */
  dust(g: Gfx) {
    for (const { x, y, r, t } of this.puffs) {
      const k = t / 0.6
      if (still()) g.disc(x, y, r, POWDER, 0.2 * (1 - k), r * 0.8, 0.5)
      else for (let i = 0; i < 7; i++) g.disc(...polar(x, y, i * 2.4, r * (0.3 + 1.1 * Math.sqrt(k)) * (0.4 + 0.6 * spread(i))), 0.001, POWDER, 0.55 * (1 - k) ** 2, r * (0.7 + 0.6 * k), 1)
    }
    // They land and crumble.
    for (const { x, y, r, t } of this.chunks) {
      const a = clamp((1 - t) * 2.5)
      g.disc(x, y, r, SHADE, a, r * 1.5, 0.3, 1)
      g.disc(x - r * 0.16, y - r * 0.18, r * 0.78, BODY, a, 0, 0, 1)
      g.disc(x - r * 0.3, y - r * 0.32, r * 0.42, LIT, a * 0.8, 0, 0, 0.8)
    }
    this.powder.draw(g)
  }

  /** A ball at `x` and `y` with snow on it, seen from above while it rolls. It is lit from the top left. */
  ball(g: Gfx, b: Ball, x: number, y: number, a: number) {
    const snow = clamp((b.r / BIG) * 4)
    if (snow <= 0) return
    const r = 0.0135 + b.r
    const turn = this.rolls.get(b.id)?.far ?? 0
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    const [dx, dy] = g.at(b.dx, b.dy)
    const long = Math.hypot(dx, dy) || 1
    const [ex, ey] = [dx / long, dy / long]
    const seen = BUMPS.map((p) => ({ ...p, x: p.x * c + p.z * s, z: p.z * c - p.x * s }))
    const at = (u: number, v: number) => [x + (u * ex - v * ey) * r, y + (u * ey + v * ex) * r] as const
    g.disc(x, y, r * 1.01, SHADE, a * snow, 0.02 + r * 0.35, 0.3, 1)
    // The lumps at the edge make it uneven.
    for (const p of seen) if (p.big > 0.19 && Math.abs(p.z) < 0.5) g.disc(...at(p.x * 0.9, p.y * 0.9), r * p.big, SHADE, a * snow, 0, 0, 1)
    // Lighter towards the light, in steps too small to see.
    for (let i = 1; i <= 7; i++) {
      const k = i / 7
      g.disc(x - r * 0.3 * k, y - r * 0.33 * k, r * (1 - 0.62 * k), mix(SHADE, LIT, k * k * 0.75 + 0.1 * k), a * snow, r * 0.12, 0.35, 0.75)
    }
    for (const p of seen) {
      if (p.z < 0.1) continue
      const [px, py] = at(p.x, p.y)
      const lit = clamp(0.5 - ((px - x) + (py - y)) / (2.4 * r))
      const [size, soft] = [r * p.big * (0.45 + 0.55 * p.z), clamp(p.z * 2.2)]
      // A dent is dark on the side of the light and bright on the other, and a lump the other way round.
      const [near, far] = p.dent ? [SHADE, LIT] : [LIT, SHADE]
      g.disc(px + size * 0.22, py + size * 0.24, size, far, a * snow * soft * (p.dent ? 0.5 * lit : 0.4), 0, 0, 0.4)
      g.disc(px, py, size * 0.86, near, a * snow * soft * (p.dent ? 0.5 : 0.25 + 0.55 * lit), 0, 0, 0.6)
    }
  }

  /** How it sounds when a paddle or a wall touches the snow on a ball. */
  crunch(s: Sound, b: Ball | undefined, pan: number, vol = 0.3) {
    const size = clamp((b?.r ?? 0) / BIG)
    if (size > 0.15) s.hush({ vol: vol * size, pan, dur: 0.12, from: 1500, to: 700 })
  }
}

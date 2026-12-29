import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, mix, TAU } from '../scenes/fx'
import type { Sound } from '../audio/sound'
import { W } from '../core/sim'

/** Places are on the court, as in the rules. `t` starts below 0 for one that goes off later. One with a `lamp` gives light. */
interface Firework { x: number; y: number; r: number; c: RGB; a: number; rays: number; turn: number; t: number; life: number; lamp?: Lamp }
/** How brightly it lights the court around it, and how fast that fades with distance. */
interface Lamp { a: number; near: number }

const COLORS: RGB[] = [[1, 0.36, 0.62], [1, 0.72, 0.26], [0.55, 0.5, 1], [0.9, 0.92, 1]]
const GOLD: RGB = [1, 0.8, 0.4]
/** More would only hide each other, and slow a phone down. */
const MOST = 6
/** Seconds that one gives light. It fades slowly, so that the next one comes before it is dark and the court never flickers. */
const LIGHT = 1.9
/** Set while the player wants less motion. */
export const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')

/** How far a rally has come, from 0 to 1. */
const growth = (rally: number) => clamp((rally - 1) / 11)

/** Lights in the sky behind the court. They are drawn before the ball, and dimmer than it. */
export class Fireworks {
  private list: Firework[] = []

  clear() { this.list = [] }

  private add(x: number, y: number, r: number, c: RGB, a: number, delay = 0, lamp?: Lamp) {
    this.list.push({ x, y, r, c, a, rays: Math.round(12 + r * 36), turn: Math.random() * TAU, t: -delay, life: (lamp ? 1.1 : 0.8) + r, lamp })
    if (this.list.length > MOST) this.list.shift()
  }

  /** One for a hit, on the side that the ball is leaving. It depends only on the hit, so that both players of an online match get the same light. */
  hit(x: number, y: number, rally: number) {
    const big = growth(rally)
    const r = 0.14 + 0.28 * big
    const turn = rally * 2.4 + y * 30
    this.add(Math.sign(x) * (0.46 + 0.12 * Math.sin(turn)), clamp(y * 0.6 + 0.25 * Math.sin(turn * 1.7), -W + r * 0.7, W - r * 0.7), r, COLORS[rally % COLORS.length], 1.1, 0, { a: 0.75 + 0.2 * big, near: 4.2 - 2.6 * big })
  }
  /** The sound of that. */
  boom(s: Sound, rally: number, pan: number) {
    const big = growth(rally)
    s.thud(0.12 + 0.22 * big)
    for (let i = 0; i < 2 + Math.round(3 * big); i++) s.note(11 + Math.floor(Math.random() * 5), { vol: 0.05 + 0.05 * big, dur: 0.25, pan, delay: 0.12 + i * 0.07 })
  }
  /** The score burst: one in the player's own colour and two in gold, where the ball got past the rival. */
  score(x: number, y: number, c: RGB) {
    const side = Math.sign(x)
    const up = y > 0 ? -1 : 1
    this.add(side * 0.68, y * 0.7, 0.34, mix(c, [1, 1, 1], 0.15), 0.95)
    this.add(side * 0.4, y * 0.7 + up * 0.26, 0.2, GOLD, 0.8, 0.14)
    this.add(side * 0.82, y * 0.7 + up * 0.42, 0.24, GOLD, 0.8, 0.28)
  }

  update(dt: number) {
    for (const f of this.list) f.t += dt
    this.list = this.list.filter((f) => f.t < (f.lamp ? Math.max(f.life, LIGHT) : f.life))
  }

  /** Where there is light, and how much. It comes up more slowly with reduced motion. */
  lights() {
    const rise = calm?.matches ? 0.5 : 0.18
    return this.list.flatMap(({ x, y, t, c, lamp }) => (lamp ? [{ x, y, c, near: lamp.near, a: lamp.a * ease(clamp(t / rise)) * (1 - ease(clamp((t - rise) / (LIGHT - rise)))) }] : []))
  }

  /** `X` and `Y` turn a place on the court into one on the screen. With reduced motion they only light up and fade. */
  draw(g: Gfx, X: (x: number, y: number) => number, Y: (x: number, y: number) => number) {
    // The light has their colour.
    for (const { x, y, c, near, a } of this.lights()) g.disc(X(x, y), Y(x, y), 0.001, c, 0.2 * a, 1.1 / Math.sqrt(near), 0.8)
    for (const f of this.list) {
      if (f.t < 0 || f.t > f.life) continue
      const k = f.t / f.life
      const still = !!calm?.matches
      const open = still ? 0.85 : 1 - (1 - k) ** 3
      const a = f.a * (still ? ease(clamp(k * 4)) : 1) * (1 - k) ** 1.3
      const tail = still ? 0.5 : 0.75 * k
      const fall = still ? 0 : 0.09 * k * k
      const x = X(f.x, f.y)
      const y = Y(f.x, f.y)
      for (let i = 0; i < f.rays; i++) {
        const angle = f.turn + (i * TAU) / f.rays
        const r = f.r * open * (i % 2 ? 1 : 0.72)
        const u = Math.cos(angle) * r
        const v = Math.sin(angle) * r
        const x1 = x + u
        const y1 = y + v + fall
        g.line(x + u * tail, y + v * tail + fall * tail, x1, y1, f.lamp ? 0.0024 : 0.0016, f.c, a * 0.7)
        // In the dark it has a heart of another colour.
        if (f.lamp && i % 3 === 0) g.disc(x + u * 0.45, y + v * 0.45 + fall * 0.5, 0.0034, GOLD, a, 0.02, 0.6)
        g.disc(x1, y1, 0.0032, mix(f.c, [1, 1, 1], 0.4), a, 0.018, 0.5)
      }
    }
  }
}

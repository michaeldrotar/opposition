import type { Sound } from '../audio/sound'
import { EGG, type Egg } from '../core/eggs'
import { FACE, type Match, type MatchEvent } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, light, mix, near, scale, TAU } from '../scenes/fx'
import { calm } from './fireworks'
import type { Place } from './skies'

type Laid = Extract<MatchEvent, { type: 'egg' }>
const WHITE: RGB = [1, 1, 1]
const YOLK: RGB = [1, 0.72, 0.24]
const BEAK: RGB = [1, 0.3, 0.05]
const GOLD: RGB = [1, 0.8, 0.42]
/** What the shell of an egg is like, what is painted on it and how. */
const SHELLS: { shell: RGB; paint: RGB; also: RGB; how: 'zigzag' | 'dots' | 'bands' }[] = [
  { shell: light('#58cfe0'), paint: light('#fff3c4'), also: light('#ff7fa8'), how: 'zigzag' },
  { shell: light('#ffc83d'), paint: light('#8f5cff'), also: light('#fff6dd'), how: 'dots' },
  { shell: light('#ff7f9f'), paint: light('#fff0e2'), also: light('#ffd23f'), how: 'bands' },
  { shell: light('#a98bff'), paint: light('#8df0c2'), also: light('#fff3c4'), how: 'zigzag' },
  { shell: light('#63d995'), paint: light('#fff3c4'), also: light('#ff9a5c'), how: 'dots' },
]
/** Both eggs of a pair have the same, and the next pair most likely another one. */
const shellOf = ({ x }: { x: number }) => SHELLS[Math.floor(Math.abs(x) * 1000) % SHELLS.length]
/** A number from 0 to 1 that is always the same for `n`. */
const chance = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }

/** An egg is a row of discs, from the blunt end to the pointed one. `at` is up from its middle, in parts of its size. */
const DISCS = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return { at: -0.13 + 0.66 * k, r: 0.9 - 0.36 * k * k } })
/** Half as wide as it is at some height. */
const wide = (at: number) => Math.max(0, ...DISCS.map((d) => d.r * d.r - (at - d.at) ** 2)) ** 0.5
const LOW = -1.03
const HIGH = 1.07

/** Seconds that a starling takes from its egg to the paddle. */
const FLIGHT = 0.6

/** What Starlings puts on the court, and the companion that it earns. */
export class Starlings {
  private shakes = new Map<number, number>()
  private shards: { x: number; y: number; vx: number; vy: number; r: number; turn: number; c: RGB; t: number }[] = []
  /** Those on their way to each paddle. */
  private flights: { who: 0 | 1; x: number; y: number; t: number }[] = []
  /** Half of each paddle, as it is drawn. */
  private halves: [number, number] | null = null
  /** Where the paddle is that the companion follows, and for how long it still dances. */
  private pet = 0
  private joy = 0

  clear() {
    this.shakes.clear()
    this.shards = []
    this.flights = []
    this.halves = null
    this.joy = 0
  }

  /** A ball hit an egg. */
  hear(e: Laid, X: Place, Y: Place, s: Sound | null, pan: number) {
    this.shakes.set(e.egg, 1)
    if (e.open) {
      const { shell, paint, also } = shellOf(e)
      for (let i = 0; i < 16; i++) {
        const a = (i * TAU) / 16 + chance(i + e.egg)
        const v = 0.16 + 0.34 * chance(i * 3 + e.egg)
        this.shards.push({ x: X(e.x, e.y) + Math.cos(a) * EGG * 0.6, y: Y(e.x, e.y) + Math.sin(a) * EGG * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.012 + 0.014 * chance(i + 7), turn: a * 3, c: [shell, shell, paint, also][i % 4], t: 0 })
      }
      this.flights.push({ who: e.who, x: X(e.x, e.y), y: Y(e.x, e.y), t: 0 })
    }
    if (!s) return
    s.note(e.open ? 4 : 9, { vol: 0.24, pan, dur: 0.22, type: 'triangle' })
    // It chirps.
    if (e.open) for (const [i, n] of [14, 17, 15, 19].entries()) s.note(n, { vol: 0.14, pan, dur: 0.16, delay: 0.1 + i * 0.075 })
  }
  dance() { this.joy = 1.6 }

  update(m: Match, dt: number) {
    for (const [id, a] of this.shakes) a < 0.02 ? this.shakes.delete(id) : this.shakes.set(id, near(a, 0, 5, dt))
    for (const s of this.shards) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - dt; s.vy *= 1 - dt }
    this.shards = this.shards.filter((s) => s.t < 0.9)
    for (const f of this.flights) f.t += dt
    this.flights = this.flights.filter((f) => f.t < FLIGHT)
    this.halves = [near(this.halves?.[0] ?? m.half(0), m.half(0), 9, dt), near(this.halves?.[1] ?? m.half(1), m.half(1), 9, dt)]
    this.pet = near(this.pet, m.p[0].y, 5, dt)
    this.joy = Math.max(0, this.joy - dt)
  }
  /** Half of a paddle. It gets longer over a moment. */
  half(m: Match, who: 0 | 1) { return this.halves?.[who] ?? m.half(who) }

  /** Behind the balls. */
  eggs(g: Gfx, X: Place, Y: Place, { sky: { nest }, wait }: Match) {
    for (const egg of nest?.eggs ?? []) {
      const left = (egg.from - nest!.now) / 60
      const [x, y] = [X(egg.x, egg.y), Y(egg.x, egg.y)]
      if (left > 0) {
        // Only its place for now.
        const { shell } = shellOf(egg)
        for (let i = 0; i < 12; i++) g.arc(x, y, EGG * (0.96 + 0.25 * left), 0.0014, (i * TAU) / 12, 0.26, shell, 0.8 * (1 - left / 1.6))
        continue
      }
      this.egg(g, x, y, egg, egg.from ? ease(clamp(-left * 5)) : ease(clamp((1.1 - wait) * 3)))
    }
    for (const s of this.shards) g.poly(s.x, s.y, s.r, 3, s.turn + s.t * 5, scale(s.c, 0.9), 1 - ease(s.t / 0.9), 0, 0.02, 0.3)
  }

  private egg(g: Gfx, x: number, y: number, laid: Egg, grown: number) {
    if (grown < 0.02) return
    const { id, cracks } = laid
    const { shell, paint, also, how } = shellOf(laid)
    const t = calm?.matches ? 0 : g.t
    const size = EGG * (0.7 + 0.3 * grown)
    const shake = this.shakes.get(id) ?? 0
    const tilt = (id % 2 ? 0.24 : -0.24) + 0.05 * Math.sin(t * 0.9 + id) + (calm?.matches ? 0 : 0.3 * shake * Math.sin(t * 34))
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)]
    /** From its middle: to the right and up, in parts of its size. */
    const at = (u: number, v: number): [number, number] => [x + (u * c + v * s) * size, y + (u * s - v * c) * size]
    const dot = (u: number, v: number, r: number, color: RGB, a: number, glow = 0, gs = 0, occ = 0) => g.disc(...at(u, v), r * size, color, a * grown, glow, gs, occ)
    // The air around it, and then a shell that is darker on one side.
    dot(0, 0, 0.9, scale(shell, 0.4), 1, 0.05, 0.5, 1)
    for (const d of DISCS) dot(0, d.at, d.r, scale(shell, 0.2), 1, 0, 0, 1)
    for (const [k, bright] of [[0.93, 0.34], [0.84, 0.5], [0.7, 0.62]]) for (const d of DISCS) dot(-0.09 * (1 - k) * 6, d.at * k + 0.05, d.r * k, scale(shell, bright), 1, 0, 0, 1)
    // What is painted on it goes around as the egg turns.
    const turn = t * 0.35 + id
    const round = (v: number, angle: number): [number, number] => { const w = wide(v) * 0.97; return [Math.sin(angle) * w, v - 0.13 * Math.cos(angle) * w] }
    const band = (v: number, thick: number, color: RGB, zig = 0) => {
      const n = 14
      let from = at(...round(v, -Math.PI / 2))
      for (let i = 1; i <= n; i++) {
        const a = -Math.PI / 2 + (i / n) * Math.PI
        // The peaks move around with it.
        const phase = (a + turn) * (6 / TAU) * 2
        const [u, w] = round(v, a)
        const to = at(u, w + zig * (Math.abs(((phase % 2) + 2) % 2 - 1) * 2 - 1))
        g.line(...from, ...to, thick * size, scale(color, 0.3 + 0.45 * Math.cos(a * 0.9 + 0.35)), grown, 0, 0, 1)
        from = to
      }
    }
    const dots = (v: number, n: number, r: number, color: RGB) => {
      for (let i = 0; i < n; i++) {
        const a = ((((turn + (i * TAU) / n) % TAU) + TAU) % TAU) - Math.PI
        if (Math.abs(a) < 1.35) dot(...round(v, a), r * (0.45 + 0.55 * Math.cos(a)), scale(color, 0.25 + 0.5 * Math.cos(a * 0.9 + 0.35)), 1, 0, 0, 1)
      }
    }
    if (how === 'zigzag') { band(0.1, 0.055, paint, 0.13); band(-0.42, 0.05, also); band(0.58, 0.05, also) }
    if (how === 'dots') { dots(-0.38, 9, 0.13, paint); dots(0.06, 9, 0.13, also); dots(0.5, 7, 0.11, paint) }
    if (how === 'bands') { band(0.52, 0.06, paint); band(0.12, 0.12, also); band(-0.3, 0.06, paint); dots(0.12, 10, 0.07, paint) }
    dot(-0.36, 0.42, 0.13, WHITE, 0.16, 0.012, 0.5)
    if (!cracks) return
    // Light comes out of the crack.
    const beat = calm?.matches ? 0.8 : 0.8 + 0.2 * Math.sin(t * 3 + id)
    const zig = Array.from({ length: 7 }, (_, i) => { const u = i / 3 - 1; return at(u * wide(0.16) * 0.95, 0.16 + (i % 6 ? (i % 2 ? 0.2 : -0.17) * (0.7 + 0.5 * chance(id + i)) : 0)) })
    const twig = [zig[3], at(0.16, 0.62)] as const
    for (const [r, color] of [[0.1, scale(shell, 0.1)], [0.042, scale(YOLK, 1.7 * beat)]] as const) {
      for (let i = 1; i < zig.length; i++) g.line(...zig[i - 1], ...zig[i], r * size, color, grown, 0, 0, 1)
      g.line(...twig[0], ...twig[1], r * 0.8 * size, color, grown, 0, 0, 1)
    }
    g.disc(...at(0, 0.16), size * 0.2, YOLK, 0.12 * beat * grown, size * 0.9, 0.7)
  }

  /** `face`: which way it looks, 1 is right. `flap` is from −1 to 1. */
  private bird(g: Gfx, x: number, y: number, s: number, face: number, flap: number, c: RGB, a = 1) {
    const wing = scale(c, 0.62)
    const at = (u: number, v: number): [number, number] => [x + face * u * s, y + v * s]
    const part = (u0: number, v0: number, u1: number, v1: number, r: number, color: RGB, glow = 0) => g.line(...at(u0, v0), ...at(u1, v1), r * s, color, a, glow, 0.4, 1)
    // The wing behind it, the tail, the body, the head with its beak and eye, and the wing in front.
    const tip = -flap * 1.05
    part(0.05, -0.1, -0.05, tip * 0.6 - 0.1, 0.13, scale(wing, 0.6))
    part(-0.05, tip * 0.6 - 0.1, -0.3, tip - 0.1, 0.07, scale(wing, 0.6))
    part(-0.3, 0.08, -1, 0.3, 0.09, wing)
    part(-0.3, 0.05, 0.22, -0.05, 0.27, c, s * 1.2)
    part(0.4, -0.27, 0.4, -0.27, 0.22, mix(c, WHITE, 0.25))
    part(0.62, -0.26, 0.86, -0.2, 0.07, BEAK)
    part(0.46, -0.32, 0.46, -0.32, 0.06, [0.02, 0.01, 0.05])
    part(0, -0.08, -0.38, tip * 0.6, 0.15, wing)
    part(-0.38, tip * 0.6, -0.85, tip * 0.95, 0.08, wing)
  }

  /** Those that sit behind the paddles, those on their way there and, with `pet`, the companion. `at` is where each paddle is. */
  birds(g: Gfx, X: Place, Y: Place, m: Match, at: [number, number], pet: boolean) {
    const still = !!calm?.matches
    const beat = (n: number) => (still ? 0.5 : Math.sin(g.t * n))
    const tall = X(1, 0) === 0
    for (const who of [0, 1] as const) {
      const flying = this.flights.filter((f) => f.who === who)
      const perch = (n: number): [number, number] => {
        const y = at[who] + this.half(m, who) * [0.78, -0.78, 0.36][n]
        const x = (who ? 1 : -1) * (FACE + 0.058)
        return [X(x, y), Y(x, y)]
      }
      const face = tall ? 1 : who ? -1 : 1
      const sit = m.p[who].flock - flying.length
      for (let n = 0; n < sit; n++) { const [x, y] = perch(n); this.bird(g, x, y - (still ? 0 : 0.004 * Math.abs(Math.sin(g.t * 5 + n * 2))), 0.03, face, 0.25 + 0.15 * beat(7 + n), GOLD) }
      flying.forEach((f, i) => {
        const k = ease(clamp(f.t / FLIGHT))
        const [x, y] = perch(Math.min(2, Math.max(0, sit) + i))
        if (still) return this.bird(g, x, y, 0.03, face, 0.4, GOLD, k)
        this.bird(g, f.x + (x - f.x) * k, f.y + (y - f.y) * k - 0.09 * Math.sin(k * Math.PI), 0.03 + 0.012 * Math.sin(k * Math.PI), Math.sign(x - f.x) || 1, Math.sin(f.t * 34), GOLD)
      })
    }
    if (!pet) return
    // It follows a little late. With every point it flies a loop.
    const turn = still ? 0 : this.joy ? ease(clamp(1 - this.joy / 1.6)) * TAU * 2 : 0
    const out = this.joy ? 0.045 : 0
    const [x, y] = [-FACE - 0.075, this.pet - this.half(m, 0) - 0.04]
    const [u, v] = [X(x, y) + Math.sin(turn) * out, Y(x, y) - (1 - Math.cos(turn)) * out + (still ? 0 : 0.008 * Math.sin(g.t * 2.1))]
    for (let i = 0; i < (this.joy ? 9 : 4); i++) {
      const q = still ? i / 9 : (g.t * 0.5 + i * 0.618) % 1
      g.poly(u - 0.02 - 0.03 * chance(i) + (tall ? 0 : -0.01 * q), v + 0.02 + 0.07 * q, 0.0055 * (1 - q * 0.6), 4, g.t + i, YOLK, 0.75 * Math.sin(Math.PI * clamp(q + 0.1)) * (this.joy ? 1 : 0.7), 0, 0.014, 0.5)
    }
    this.bird(g, u, v, 0.042, 1, this.joy ? beat(26) : beat(11) * 0.8, GOLD)
  }
}

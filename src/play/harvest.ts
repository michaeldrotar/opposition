import { FULL, ripeness, type Fruit } from '../core/harvest'
import type { MoteKind } from '../core/powerups'
import { FACE, W, type Match } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { aged, between, clamp, ease, lerp, links, mix, near, scale, still, TAU, WHITE, type Point } from '../scenes/fx'

const DARK: RGB = [0, 0, 0]
const LEAF: RGB = [0.34, 0.78, 0.2]
export const WHEAT: RGB = [1, 0.8, 0.36]
/** What two power-ups do to a ball that carries fruit, for the court when somebody takes one. */
export const LADEN: Partial<Record<MoteKind, string>> = { split: 'extra ball without fruit', veil: 'ball and fruit dark past the net' }
/** Apple, pear, a plum with a ring like Saturn’s, cranberries, and a gourd with bands like Jupiter’s. */
const SKIN: RGB[] = [[1, 0.16, 0.12], [0.72, 0.86, 0.14], [0.6, 0.2, 0.95], [0.95, 0.08, 0.3], [1, 0.62, 0.14]]
/** How far apart those that a ball takes along are. */
const GAP = 0.06

/** A fruit in light. `ripe`: from 0, just begun, to 1. */
export function fruit(g: Gfx, x: number, y: number, r: number, kind: number, ripe = 1, a = 1) {
  const c = mix(scale(LEAF, 0.5), SKIN[kind], ease(ripe))
  const glow = 0.012 + 0.05 * ripe
  const orb = (dx: number, dy: number, k: number) => g.disc(x + dx * r, y + dy * r, r * k, scale(c, 0.8), a, glow * k, 0.55 * ripe, 1)
  if (kind === 1) { orb(0, -0.5, 0.56); orb(0, 0.3, 0.86) }
  else if (kind === 3) { orb(-0.55, 0.3, 0.56); orb(0.55, 0.3, 0.56); orb(0, -0.45, 0.6) }
  else orb(0, 0, 0.98)
  if (kind === 2) {
    // Half of the ring is behind it.
    const ring = Array.from({ length: 21 }, (_, i) => {
      const [u, v] = [Math.cos((i * Math.PI) / 10) * 1.75, Math.sin((i * Math.PI) / 10) * 0.5]
      return { x: x + (u * 0.94 + v * 0.34) * r, y: y + (v * 0.94 - u * 0.34) * r, behind: i >= 10 && Math.hypot(u, v) < 1 }
    })
    links(ring, (p, q) => { if (!p.behind && !q.behind) g.line(p.x, p.y, q.x, q.y, r * 0.07, mix(WHEAT, WHITE, 0.3), 0.85 * a * ripe) })
  }
  if (kind === 4) for (const d of [-0.42, 0.02, 0.46]) g.line(x - r * Math.sqrt(1 - d * d) * 0.8, y + d * r, x + r * Math.sqrt(1 - d * d) * 0.8, y + d * r, r * 0.09, mix(c, DARK, 0.75), a * ripe, 0, 0, 0.9)
  // A shine, a stalk and a leaf.
  g.disc(x - r * 0.32, y - r * (kind === 1 ? 0.05 : 0.36), r * 0.17, WHITE, 0.7 * a * ripe)
  const top = y - r * (kind === 1 || kind === 3 ? 1 : 0.92)
  g.line(x, top, x + r * 0.12, top - r * 0.42, r * 0.07, LEAF, 0.8 * a)
  g.line(x + r * 0.3, top - r * 0.3, x + r * 0.62, top - r * 0.46, r * 0.17, LEAF, 0.9 * a)
}

const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
/** One that has been gathered, on its way to the score of whoever won it. */
interface Won extends Point { kind: number; to: 0 | 1; t: number }
/** What a ball takes along, and where it has been. `far` is how long the way to there was. */
interface Train { kinds: number[]; path: (Point & { far: number })[]; load: number }

/** What grows on the court, and what the balls have gathered of it. */
export class Harvest {
  /** How large each looks, which grows over a moment. */
  private grown = new Map<Fruit, number>()
  private trains = new Map<number, Train>()
  private won: Won[] = []
  private last: Fruit[] = []

  /** Somebody won the point, with what the ball carried that got past the other. */
  win(m: Match, who: 0 | 1) {
    for (const [id, train] of this.trains) {
      if (m.balls.some((b) => b.id === id) || !train.load || (train.path.at(-1)?.x ?? 0) > 0 === !!who) continue
      train.kinds.forEach((kind, i) => this.won.push({ ...this.behind(train, i), kind, to: who, t: -i * 0.09 }))
      this.trains.delete(id)
      return
    }
  }

  private behind({ path }: Train, i: number): Point {
    const back = (path.at(-1)?.far ?? 0) - GAP * (i + 1)
    let n = path.length - 1
    while (n > 0 && path[n].far > back) n--
    const [p, q] = [path[n], path[Math.min(path.length - 1, n + 1)]]
    const k = clamp((back - p.far) / (q.far - p.far || 1))
    return { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) }
  }

  /** `k`: how far between the last two ticks. */
  update(m: Match, k: number, dt: number) {
    if (!m.terms.harvest) return
    this.won = aged(this.won, dt, 0.75)
    for (const f of this.grown.keys()) if (!m.crop.includes(f)) this.grown.delete(f)
    for (const f of m.crop) this.grown.set(f, near(this.grown.get(f) ?? 0, 0.25 + 0.75 * ripeness(f, m.rally), 7, dt))
    const gone = this.last.filter((f) => !m.crop.includes(f))
    this.last = m.crop
    for (const b of m.balls) {
      const at = between(b, k)
      const closest = (p: Point, q: Point) => distance(p, at) - distance(q, at)
      let train = this.trains.get(b.id)
      if (!train) {
        // After a hit it is another ball, which goes on with what the one before it had.
        const [old] = [...this.trains].filter(([id, t]) => t.load === b.load && t.load && !m.balls.some((o) => o.id === id)).sort(([, p], [, q]) => closest(p.path.at(-1)!, q.path.at(-1)!))
        train = old?.[1] ?? { kinds: [], path: [], load: 0 }
        if (old) this.trains.delete(old[0])
        this.trains.set(b.id, train)
      }
      while (train.kinds.length < b.load) train.kinds.push((gone.sort(closest).shift() ?? { kind: (b.id + train.kinds.length) % SKIN.length }).kind)
      train.kinds.length = train.load = b.load
      const end = train.path.at(-1)
      const step = end ? distance(at, end) : 0
      if (!end || step > 0.004) train.path.push({ ...at, far: (end?.far ?? 0) + step })
      while (train.path.length > 2 && train.path[1].far < train.path.at(-1)!.far - GAP * (FULL + 2)) train.path.shift()
    }
    // Whatever was lost without a point has left by the next serve.
    if (m.wait > 0) for (const id of this.trains.keys()) if (!m.balls.some((b) => b.id === id)) this.trains.delete(id)
  }

  /** Behind the balls. Every fruit hangs on a vine from the wall that is nearer. `who` is the player who looks. */
  draw(g: Gfx, m: Match, who: 0 | 1 | null = null) {
    if (!m.terms.harvest) return
    const t = g.time
    for (const f of m.crop) {
      const size = this.grown.get(f) ?? 0
      const ripe = clamp((size - 0.25) / 0.75)
      const side = Math.sign(f.y) || 1
      const sway = 0.006 * Math.sin(t * 0.9 + f.x * 20)
      // It curls on its way, and ends where the fruit is.
      const vine = Array.from({ length: 15 }, (_, i): [number, number] => {
        const q = i / 14
        return [lerp(f.x + 0.1 * Math.sign(f.x), f.x, ease(q)) + Math.sin(q * Math.PI * 2.2) * 0.022 * (1 - q) + sway * q, lerp(side * W, f.y, q)]
      })
      links(vine, (from, to, i) => {
        g.court.line(...from, ...to, 0.0016, LEAF, 0.2 + 0.16 * ripe)
        // Leaves to both sides.
        const out = i % 8 === 2 ? 1 : -1
        if (i % 4 === 2) for (const [q, wide] of [[0.007, 0.003], [0.0135, 0.0048], [0.021, 0.0026]]) g.court.disc(to[0] + out * q, to[1] - side * q * 0.6, wide, LEAF, 0.3 + 0.2 * ripe)
      })
      const [x, y] = g.at(f.x + sway, f.y)
      // Only what is ripe shines.
      if (ripe > 0.9) g.disc(x, y, 0.02, WHEAT, (0.34 + 0.06 * Math.sin(t * 2.2 + f.x * 9)) * (ripe - 0.9) * 10, 0.085, 0.8)
      fruit(g, x, y, 0.034 * size, f.kind, ripe, 0.55 + 0.45 * ripe)
    }
    for (const b of m.balls) {
      const train = this.trains.get(b.id)
      // A veil hides each where it hides the ball, and not before.
      if (train) for (let i = train.kinds.length - 1; i >= 0; i--) { const p = this.behind(train, i); fruit(g, ...g.at(p.x, p.y), 0.021, train.kinds[i], 1, 0.95 * m.shown({ ...b, ...p }, who)) }
    }
    for (const w of this.won) {
      const q = ease(clamp(w.t / 0.6))
      const [x, y, size] = still() ? [w.x, w.y, 1] : [lerp(w.x, w.to ? 0.13 : -0.13, q), lerp(w.y, -W + 0.12, q) + 0.12 * Math.sin(q * Math.PI), 1 - 0.4 * q]
      fruit(g, ...g.at(clamp(x, -1, 1), y), 0.02 * size, w.kind, 1, 1 - clamp((w.t - 0.5) / 0.25))
    }
    // What the point is worth, once that is more than usual.
    const most = Math.max(0, ...m.balls.map((b) => b.load))
    if (most) g.text(`+${most + 1}`, ...g.at(0, W - 0.07), 26, WHEAT, 0.95, 'center', 600)
  }
}

const AUTUMN: RGB[] = [[1, 0.55, 0.1], [1, 0.2, 0.08], [1, 0.78, 0.2], [0.75, 0.12, 0.16]]
interface Leaf extends Point { vx: number; vy: number; turn: number; spin: number; size: number; c: RGB; t: number; life: number }

/** The reward: leaves that whirl up along the way of the player’s own paddle while it boosts. */
export class Leaves {
  private list: Leaf[] = []
  private due = 0

  update(m: Match, dt: number, worn: boolean) {
    const [p] = m.p
    this.due = worn && p.dash > 0 ? this.due + dt * 150 : 0
    for (; this.due >= 1; this.due--) {
      const n = this.list.length
      const s = Math.random()
      this.list.push({ x: -FACE - 0.03 + Math.random() * 0.06, y: p.y - p.lean * s * 0.1, vx: 0.1 + Math.random() * 0.75, vy: p.lean * (0.9 * s - 0.25), turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 9, size: 0.019 + Math.random() * 0.014, c: AUTUMN[n % AUTUMN.length], t: 0, life: 1.1 + Math.random() * 0.9 })
    }
    this.list = this.list.slice(-90)
    this.list = aged(this.list, dt)
    if (!still()) for (const l of this.list) {
      const slow = Math.exp(-2.6 * dt)
      l.vx *= slow
      l.vy *= slow
      // They whirl on their way.
      l.x += (l.vx + 0.05 * Math.cos(l.turn)) * dt
      l.y += (l.vy + 0.09 * Math.sin(l.turn * 0.8)) * dt
      l.turn += l.spin * dt
    }
  }

  /** Behind the balls, and dimmer than they are. */
  draw(g: Gfx) {
    for (const l of this.list) {
      const a = 0.62 * clamp(l.t * 8) * (1 - l.t / l.life) ** 0.8
      // Seen from the side for a moment when it turns over.
      const flat = still() ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(l.turn * 0.7 + l.size * 300))
      const [x, y] = g.at(l.x, l.y)
      const [c, s] = [Math.cos(l.turn), Math.sin(l.turn)]
      const at = (u: number, v: number): [number, number] => [x + (u * c - v * flat * s) * l.size, y + (u * s + v * flat * c) * l.size]
      // From the stalk to the tip, widest before the middle.
      links([[-1.3, 0.12, 0], [-0.8, 0, 0.05], [-0.62, 0, 0.2], [-0.4, 0, 0.36], [-0.1, 0, 0.46], [0.2, 0, 0.42], [0.45, 0, 0.32], [0.7, 0, 0.19], [0.95, 0.03, 0.07]], ([u0, v0], [u1, v1, wide]) => g.strip(...at(u0, v0), ...at(u1, v1), l.size * wide * flat, l.c, a))
      g.line(...at(-0.7, 0), ...at(0.7, 0), l.size * 0.035, WHEAT, a * 0.8)
    }
  }
}

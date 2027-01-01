import type { Sound } from '../audio/sound'
import { bodiesOf, PAIR } from '../core/pair'
import { TICK, type Ball, type Match } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { aged, between, clamp, ease, links, mix, polar, still, TAU, WHITE, type Point } from '../scenes/fx'

export const ROSE: RGB = [1, 0.13, 0.27]
export const GOLD: RGB = [1, 0.6, 0.18]

/** Every ball to draw. Two that circle each other are two, and the second one’s `id` is below 0. */
export function apart(b: Ball): Ball[] {
  if (b.turn === undefined) return [b]
  // Before the serve they stand still.
  const before = bodiesOf({ ...b, x: b.px, y: b.py, turn: b.turn - (b.px === b.x ? 0 : PAIR.spin * TICK) })
  return bodiesOf(b).map((at, i) => ({ ...b, ...at, px: before[i].x, py: before[i].y, id: i ? -b.id : b.id }))
}
/** One of the two is rose and the other gold. The colour of a shot can still be told. */
export const tint = (b: Ball, c: RGB): RGB => (b.turn === undefined ? c : mix(c, b.id < 0 ? GOLD : ROSE, b.kind === 'set' ? 0.85 : 0.35))

/** What holds the two together, behind them: the way that they go round, and before a serve where they are about to go. */
export function bond(g: Gfx, m: Match, k: number) {
  for (const b of m.balls) {
    if (b.turn === undefined) continue
    const a = m.shown(b, 0)
    const at = { ...b, ...between(b, k) }
    const n = 20
    // Each leaves a part of the ring behind it, which fades until the other one gets there.
    ;[ROSE, GOLD].forEach((c, side) => {
      const half = Array.from({ length: n + 1 }, (_, i) => bodiesOf({ ...at, turn: b.turn! - (i / n) * (TAU / 2) })[side])
      links(half, (p, q, i) => g.court.strip(p.x, p.y, q.x, q.y, 0.0016, c, a * (0.75 - 0.6 * (i / n)), 0.018, 0.4))
    })
    g.court.disc(at.x, at.y, 0.002, mix(ROSE, GOLD, 0.5), 0.35 * a, PAIR.far * 1.5, 0.9)
    if (m.wait > 0) for (let i = 1; i <= 3; i++) g.court.disc(b.dir * (PAIR.far + 0.02 + i * 0.03), 0, 0.004, mix(ROSE, WHITE, 0.4), 0.7 - i * 0.15)
  }
}

/** A third above the usual note, while they are together. */
export const harmony = (s: Sound, pan: number) => { for (const [i, note] of [7, 9].entries()) s.note(note, { vol: 0.13, dur: 0.5, pan, delay: 0.05 + i * 0.07 }) }
/** One goes up and one down. */
export const farewell = (s: Sound, pan: number) => { for (const [note, side] of [[10, -0.3], [3, 0.3]]) s.note(note, { vol: 0.2, dur: 0.8, pan: clamp(pan + side, -1, 1), delay: 0.04, type: 'triangle' }) }

/** The petals of a rose from the outside in: how many, how far out and how big they are, how much of each can be seen, and when they open. */
const PETALS = [[5, 0.5, 0.52, 0.4, 0], [5, 0.3, 0.38, 0.36, 0.1], [3, 0.12, 0.24, 0.48, 0.2]] as const
const LIFE = 1.1
/** A rose of light opens where the player has hit the ball, and fades. */
export class Roses {
  private list: (Point & { t: number; turn: number })[] = []

  open(x: number, y: number) { this.list = [...this.list, { x, y, t: 0, turn: y * 9 }].slice(-3) }
  update(dt: number) { this.list = aged(this.list, dt, LIFE) }
  /** Behind the balls, and dimmer than they are. With reduced motion it only lights up and fades. */
  draw(g: Gfx) {
    for (const { x, y, t, turn } of this.list) {
      const [u, v] = g.at(x, y)
      const a = ease(clamp(t / 0.12)) * (1 - ease(clamp((t - 0.35) / (LIFE - 0.35))))
      g.disc(u, v, 0.004, ROSE, 0.2 * a, 0.12, 0.7)
      PETALS.forEach(([n, out, size, seen, late], ring) => {
        const open = still() ? 1 : ease(clamp((t - late) / 0.4 + 0.15))
        const r = 0.082 * open
        const c = mix(ROSE, mix(GOLD, WHITE, 0.3), ring * 0.3)
        for (let i = 0; i < n; i++) {
          const angle = turn + ((i + ring / 2) * TAU) / n + 0.5 * (1 - open)
          const at = polar(u, v, angle, out * r)
          g.disc(...at, size * r, c, 0.06 * a)
          // Only the outer edge of a petal, so that they lie on each other.
          g.arc(...at, size * r, 0.0011, angle - (seen * TAU) / 2, seen * TAU, c, 0.55 * a, 0.012, 0.4)
        }
      })
    }
  }
}

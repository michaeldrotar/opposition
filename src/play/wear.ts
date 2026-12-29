import { FACE } from '../core/sim'
import type { Gfx, RGB } from '../gfx/gfx'
import { mix } from '../scenes/fx'
import { calm } from './fireworks'
import type { Place } from './skies'

type Point = { x: number; y: number }
const WHITE: RGB = [1, 1, 1]
const GREEN: RGB = [0.16, 1, 0.55]
const VIOLET: RGB = [0.6, 0.32, 1]
const GOLD: RGB = [1, 0.74, 0.3]
const FOLDS = 7
/** With reduced motion, everything here keeps its shape. */
const time = (g: Gfx) => (calm?.matches ? 0 : g.t)

/** Flames behind the player's own paddle and around its ends, in its own colour, so that it is still clear whose it is. */
export function corona(g: Gfx, X: Place, Y: Place, y: number, half: number, you: RGB) {
  const t = time(g)
  const c = mix(you, WHITE, 0.25)
  const u = -FACE - 0.018
  g.line(X(u, y - half), Y(u, y - half), X(u, y + half), Y(u, y + half), 0.012, c, 0.12, 0.05, 1.2)
  const n = Math.round(half * 320)
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * 2 - 1
    // They lean outwards towards the ends.
    const lean = s * 0.75 + 0.12 * Math.sin(i * 3.7 + t * 2)
    const r = 0.028 + 0.016 * Math.sin(i * 2.4 + t * 5) + 0.01 * Math.sin(i * 5.1 - t * 8)
    const v = y + s * half
    // Each one fades towards its tip.
    for (const part of [1, 0.75, 0.5]) {
      const [x1, y1] = [u - Math.cos(lean) * r * part, v + Math.sin(lean) * r * part]
      g.line(X(u, v), Y(u, v), X(x1, y1), Y(x1, y1), 0.0011, c, 0.13, 0.016, 0.7)
    }
  }
}

/** Curtains of light to both sides of where the ball has been. */
export function aurora(g: Gfx, pts: Point[], tall: boolean, a: number) {
  const t = time(g)
  /** The folds belong to the place, so that they stay where they are while the ball flies on. */
  const fold = ({ x, y }: Point, k: number, side: number) => {
    const along = tall ? y : x
    return side * (0.055 + 0.022 * side * Math.sin(along * 21 + t * 2) + 0.01 * Math.sin(along * 47 - t * 3)) * Math.sin(Math.min(1, k * 1.15) * Math.PI) ** 0.5
  }
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]]
    const k = i / pts.length
    for (const side of [-1, 1]) {
      const [from, to] = [fold(p, (i - 1) / pts.length, side), fold(q, k, side)]
      for (let n = 1; n <= FOLDS; n++) {
        const h = n / FOLDS
        g.strip(tall ? p.x + from * h : p.x, tall ? p.y : p.y + from * h, tall ? q.x + to * h : q.x, tall ? q.y : q.y + to * h, 0.0052, mix(GREEN, VIOLET, h), 0.34 * a * k * (1 - 0.7 * h), 0.012, 0.3)
      }
    }
  }
}

/** A golden glow around the ball and sparks that fall behind. `a` is for them and `ball` for what is around the ball. */
export function sparks(g: Gfx, pts: Point[], r: number, a: number, ball: number) {
  const last = pts.at(-1)
  if (!last) return
  const t = time(g)
  g.disc(last.x, last.y, r * 1.25, GOLD, 0.5 * ball, 0.07, 0.8)
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i]
    const old = 1 - i / pts.length
    // Each one flies off to its own side.
    const n = Math.round((p.x + p.y * 3) * 997)
    const out = (((n * 0.618034) % 1) - 0.5) * 0.14 * old
    const q = pts[i + 1]
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1
    g.disc(p.x - ((q.y - p.y) / d) * out, p.y + ((q.x - p.x) / d) * out, 0.0034 * (1 - 0.6 * old), GOLD, a * (1 - old) * (0.75 + 0.25 * Math.sin(t * 20 + n)), 0.012, 0.6)
  }
}

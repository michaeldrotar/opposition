import { randoms } from '../../core/sim'
import type { Event } from '../../core/holidays'

/* What all scenes are drawn with. */

export type G = CanvasRenderingContext2D
export type Point = [x: number, y: number]
export interface Box { x: number; y: number; w: number; h: number }
/** `box` is where some words of the page are. `tall`: a phone, held upright. */
export interface View { w: number; h: number; tall: boolean; box: (of: string) => Box; event: Event }
/** `back` doesn’t move and is drawn once. `still` is the moment to show if nothing may move, and `start` the one to play from, if that is another. `top` is the red, green and blue behind the line at the top, if it isn’t almost black. */
export interface Scene { still: number; start?: number; top?: string; back: (g: G, v: View) => void; front: (g: G, v: View, t: number) => void }
type Paint = string | CanvasGradient | CanvasPattern
type Stops = readonly (readonly [at: number, color: string])[]

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
/** From 0 to 1 with a gentle start and end, for `k` from 0 to 1 and beyond. */
export const ease = (k: number) => { const q = clamp(k); return q * q * (3 - 2 * q) }
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const between = (a: Point, b: Point, k: number): Point => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]
/** A number from 0 to 1 that is always the same for `n`. */
export const chance = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }
/** What is left of `v` after going round, also below 0. */
export const wrap = (v: number, n: number) => ((v % n) + n) % n
/** `n + 1` points along a line, each from how far along it is, from 0 to 1. */
export const along = (n: number, at: (k: number) => Point) => Array.from({ length: n + 1 }, (_, i) => at(i / n))

const dyed = (light: CanvasGradient, stops: Stops) => { for (const [at, color] of stops) light.addColorStop(at, color); return light }
/** Colours from one point to another. */
export const shift = (g: G, from: Point, to: Point, stops: Stops) => dyed(g.createLinearGradient(...from, ...to), stops)
/** Colours from the circle `x0 y0 r0` out to the circle `x1 y1 r1`. */
export const spread = (g: G, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, stops: Stops) => dyed(g.createRadialGradient(x0, y0, r0, x1, y1, r1), stops)

export function oval(g: G, x: number, y: number, rx: number, ry: number, turn: number, paint: Paint) {
  g.fillStyle = paint
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, TAU)
  g.fill()
}
export const dot = (g: G, x: number, y: number, r: number, paint: Paint) => oval(g, x, y, r, r, 0, paint)
export function bar(g: G, x: number, y: number, w: number, h: number, paint: Paint, r = Math.min(w, h) / 2) {
  g.fillStyle = paint
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}
export function outline(g: G, points: readonly Point[], close = false) {
  g.beginPath()
  for (const at of points) g.lineTo(...at)
  if (close) g.closePath()
}
export function shape(g: G, points: readonly Point[], paint: Paint) {
  outline(g, points, true)
  g.fillStyle = paint
  g.fill()
}
export function line(g: G, points: readonly Point[], paint: Paint, wide: number, close = false) {
  outline(g, points, close)
  g.strokeStyle = paint
  g.lineWidth = wide
  g.stroke()
}
/** A line from one point to another that bends towards a third. */
export function bow(g: G, from: Point, bend: Point, to: Point, paint: Paint, wide: number) {
  g.beginPath()
  g.moveTo(...from)
  g.quadraticCurveTo(...bend, ...to)
  g.strokeStyle = paint
  g.lineWidth = wide
  g.stroke()
}
/** Whatever `draw` changes about the pen is as before after it. */
export function apart(g: G, draw: () => void) {
  g.save()
  draw()
  g.restore()
}
/** Draw around `x y`, turned and in another size. */
export const at = (g: G, x: number, y: number, turn: number, [sx, sy]: Point, draw: () => void) => apart(g, () => {
  g.translate(x, y)
  g.rotate(turn)
  g.scale(sx, sy)
  draw()
})
/** Add light to what is there, instead of covering it. */
export function shine(g: G, draw: () => void) {
  g.globalCompositeOperation = 'lighter'
  draw()
  g.globalCompositeOperation = 'source-over'
}

/** A canvas of its own. */
export function sheet(w: number, h: number, draw?: (g: G) => void) {
  const made = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw?.(made.getContext('2d')!)
  return made
}
/** The pen of such a canvas, which gets this size and is empty again. */
export function blank(canvas: HTMLCanvasElement, w: number, h: number) {
  const [width, height] = [Math.round(w), Math.round(h)]
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
  const g = canvas.getContext('2d')!
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.clearRect(0, 0, width, height)
  return g
}
const sprites = new Map<string, HTMLCanvasElement>()
/** The same picture every time it is asked for by this name. */
export const sprite = (name: string, w: number, h: number, draw: (g: G) => void) =>
  sprites.get(name) ?? sprites.set(name, sheet(w, h, draw)).get(name)!

/** A soft light in a colour such as `#ff9a4d`. */
export function glow(g: G, x: number, y: number, r: number, color: string, a = 1) {
  const light = sprite(color, 128, 128, (s) => {
    s.fillStyle = spread(s, 64, 64, 0, 64, 64, 64, [[0, `${color}ff`], [0.12, `${color}cc`], [0.3, `${color}55`], [0.6, `${color}18`], [1, `${color}00`]])
    s.fillRect(0, 0, 128, 128)
  })
  g.globalAlpha = clamp(a)
  g.drawImage(light, x - r, y - r, r * 2, r * 2)
  g.globalAlpha = 1
}
/** The whole picture, from its top to its bottom. */
export function fill(g: G, { w, h }: Pick<Box, 'w' | 'h'>, stops: Stops) {
  g.fillStyle = shift(g, [0, 0], [0, h], stops)
  g.fillRect(0, 0, w, h)
}
export function stars(g: G, { w, h }: Pick<Box, 'w' | 'h'>, n: number, color = '#ffffff', seed = 3) {
  const dice = randoms(seed)
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.25 + 0.7 * dice() ** 2
    dot(g, dice() * w, dice() * h, 0.4 + 1.1 * dice() ** 3, color)
  }
  g.globalAlpha = 1
}
/** Land from edge to edge. `top` says how high it is, from 0 to 1 across the picture. */
export const land = (g: G, { w, h }: Pick<Box, 'w' | 'h'>, color: string, top: (k: number) => number) =>
  shape(g, [[0, h], ...along(120, (k) => [k * w, top(k)]), [w, h]], color)

/** How far a place is from a box. */
export const from = (b: Box, x: number, y: number) => Math.hypot(Math.max(b.x - x, x - b.x - b.w, 0), Math.max(b.y - y, y - b.y - b.h, 0))
/** Darkens what is behind some words, so that they can be read whatever happens there. It fades out over `soft` pixels around them. */
export function shade(g: G, { x, y, w, h }: Box, color: string, a: number, soft = 60) {
  const n = 24
  const dark = sprite(`shade ${color}`, n * 3, n * 3, (s) => {
    s.fillStyle = color
    const near = (i: number) => ease((Math.min(i, n * 3 - 1 - i) + 0.5) / n)
    for (let i = 0; i < n * 3; i++) for (let j = 0; j < n * 3; j++) {
      s.globalAlpha = near(i) * near(j)
      s.fillRect(i, j, 1, 1)
    }
  })
  // The corners keep their size, and only what is between them stretches.
  g.globalAlpha = a
  const [xs, ys] = [[x - soft, x, x + w, x + w + soft], [y - soft, y, y + h, y + h + soft]].map((all) => all.map(Math.round))
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.drawImage(dark, i * n, j * n, n, n, xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j])
  g.globalAlpha = 1
}

/* What is on every court. */

/** Where a court is on the screen, and which way it runs. */
export interface Field { x0: number; x1: number; y0: number; y1: number; up: boolean }
/** `u` goes from this player’s paddle, 0, to the other, 1, and `v` across, from -1 to 1. */
export const place = ({ x0, x1, y0, y1, up }: Field, u: number, v: number): Point =>
  up ? [lerp(x0, x1, (v + 1) / 2), lerp(y1, y0, u)] : [lerp(x0, x1, u), lerp(y0, y1, (v + 1) / 2)]
/** `lit` goes from 1, just hit, to 0. */
export function paddle(g: G, x: number, y: number, long: number, up: boolean, color: string, lit = 0) {
  const [w, h] = up ? [long, long * 0.13] : [long * 0.13, long]
  shine(g, () => { for (const k of [-0.36, -0.12, 0.12, 0.36]) glow(g, x + (up ? k * long : 0), y + (up ? 0 : k * long), long * (0.42 + 0.2 * lit), color, 0.5 + 0.5 * lit) })
  bar(g, x - w / 2, y - h / 2, w, h, '#fffaf2')
}
/** A ribbon that gets wider and brighter towards its end. */
export function trail(g: G, points: Point[], width: number, color: string, a = 1) {
  const [start, end] = [points[0], points.at(-1)!]
  if (Math.hypot(end[0] - start[0], end[1] - start[1]) < 2) return
  const [left, right] = [1, -1].map((side) => points.map(([x, y], i): Point => {
    const [p, q] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
    const half = ((width / 2) * i * side) / points.length / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1)
    return [x - (q[1] - p[1]) * half, y + (q[0] - p[0]) * half]
  }))
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = a
  shape(g, [...left, ...right.reverse()], shift(g, start, end, [[0, `${color}00`], [0.5, `${color}40`], [1, `${color}ff`]]))
  g.globalAlpha = 1
}
export function ball(g: G, x: number, y: number, r: number, color: string) {
  shine(g, () => glow(g, x, y, r * 5.5, color, 0.9))
  dot(g, x, y, r, '#fff')
}

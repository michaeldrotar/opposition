import { randoms } from '../core/sim'
import type { Event } from '../core/holidays'
import { valentines } from './scenes/valentines'
import { thanksgiving } from './scenes/thanksgiving'
import { easter } from './scenes/easter'
import { moonbow } from './scenes/st-patricks'

/**
 * The first screen while a holiday is on, drawn behind its words: a court from edge to edge,
 * on which a rally goes on by the rules of the holiday, with its reward on. Each frame depends
 * only on the time, so that any of them can also stand still.
 */
export type G = CanvasRenderingContext2D
export interface Box { x: number; y: number; w: number; h: number }
/** `box` is where some words of the page are. `tall`: a phone, held upright. */
export interface View { w: number; h: number; tall: boolean; box: (of: string) => Box; event: Event }
/** `back` doesn’t move and is drawn once. `still` is the moment to show if nothing may move. `top` is the red, green and blue behind the line at the top, if it isn’t almost black. */
export interface Scene { still: number; top?: string; back: (g: G, v: View) => void; front: (g: G, v: View, t: number) => void }

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const ease = (k: number) => k * k * (3 - 2 * k)
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** A number from 0 to 1 that is always the same for `n`. */
export const chance = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }

const sprites = new Map<string, HTMLCanvasElement>()
export function sprite(name: string, w: number, h: number, draw: (g: G) => void) {
  let made = sprites.get(name)
  if (!made) {
    made = Object.assign(document.createElement('canvas'), { width: w, height: h })
    draw(made.getContext('2d')!)
    sprites.set(name, made)
  }
  return made
}
/** A soft light in a colour such as `#ff9a4d`. */
export function glow(g: G, x: number, y: number, r: number, color: string, a = 1) {
  const light = sprite(color, 128, 128, (s) => {
    const fill = s.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [at, alpha] of [[0, 'ff'], [0.12, 'cc'], [0.3, '55'], [0.6, '18'], [1, '00']] as const) fill.addColorStop(at, color + alpha)
    s.fillStyle = fill
    s.fillRect(0, 0, 128, 128)
  })
  g.globalAlpha = clamp(a)
  g.drawImage(light, x - r, y - r, r * 2, r * 2)
  g.globalAlpha = 1
}
export function fill(g: G, { w, h }: View, stops: [at: number, color: string][]) {
  const sky = g.createLinearGradient(0, 0, 0, h)
  for (const [at, color] of stops) sky.addColorStop(at, color)
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
}
export function stars(g: G, { w, h }: View, n: number, color = '#ffffff', seed = 3) {
  const dice = randoms(seed)
  g.fillStyle = color
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.25 + 0.7 * dice() ** 2
    g.beginPath()
    g.arc(dice() * w, dice() * h, 0.4 + 1.1 * dice() ** 3, 0, TAU)
    g.fill()
  }
  g.globalAlpha = 1
}
/** Land from edge to edge. `top` says how high it is, from 0 to 1 across the picture. */
export function land(g: G, { w, h }: View, color: string | CanvasGradient, top: (k: number) => number) {
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, h)
  for (let i = 0; i <= 120; i++) g.lineTo((i / 120) * w, top(i / 120))
  g.lineTo(w, h)
  g.fill()
}
/** Darkens what is behind some words, so that they can be read whatever happens there. It fades out over `soft` pixels around them. */
export function shade(g: G, { x, y, w, h }: Box, color: string, a: number, soft = 60) {
  const n = 24
  const dark = sprite(`shade ${color}`, n * 3, n * 3, (s) => {
    s.fillStyle = color
    const near = (i: number) => ease(clamp((Math.min(i, n * 3 - 1 - i) + 0.5) / n))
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

/** A rally that never ends, `beat` seconds for each way. `u` goes from this player’s paddle, 0, to the other, 1, and `v` across, from -1 to 1. */
class Rally {
  constructor(private beat: number, private seed: number, private wide = 1, private bends = 0.5) {}
  private spot(n: number) { return (chance(n + this.seed) * 2 - 1) * this.wide }
  /** Which hit was the last one, and how long ago. */
  last(t: number) { const n = Math.floor(t / this.beat); return { n, side: ((n % 2) + 2) % 2, ago: t - n * this.beat, v: this.spot(n) } }
  ball(t: number) {
    const { n, side, ago } = this.last(t)
    const k = ago / this.beat
    const bend = (chance(n * 3 + this.seed) - 0.5) * 2 * this.bends
    return { u: side ? 1 - k : k, v: lerp(this.spot(n), this.spot(n + 1), k) + bend * Math.sin(k * Math.PI) * 0.6 }
  }
  paddle(side: 0 | 1, t: number) {
    const k = t / this.beat
    const from = Math.floor((k - side) / 2) * 2 + side
    return lerp(this.spot(from), this.spot(from + 2), ease(clamp(((k - from) / 2 - 0.12) / 0.7)))
  }
}
/** Where a court is on the screen, and which way it runs. */
export interface Field { x0: number; x1: number; y0: number; y1: number; up: boolean }
export const place = ({ x0, x1, y0, y1, up }: Field, u: number, v: number): [number, number] =>
  up ? [lerp(x0, x1, (v + 1) / 2), lerp(y1, y0, u)] : [lerp(x0, x1, u), lerp(y0, y1, (v + 1) / 2)]
export function paddle(g: G, x: number, y: number, long: number, up: boolean, color: string, lit = 0) {
  const [w, h] = up ? [long, long * 0.13] : [long * 0.13, long]
  g.globalCompositeOperation = 'lighter'
  for (const k of [-0.36, -0.12, 0.12, 0.36]) glow(g, x + (up ? k * long : 0), y + (up ? 0 : k * long), long * (0.42 + 0.2 * lit), color, 0.5 + 0.5 * lit)
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#fffaf2'
  g.beginPath()
  g.roundRect(x - w / 2, y - h / 2, w, h, Math.min(w, h) / 2)
  g.fill()
}
/** A ribbon that gets wider and brighter towards its end. */
export function trail(g: G, points: [number, number][], width: number, color: string, a = 1) {
  const [from, to] = [points[0], points.at(-1)!]
  if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 2) return
  const light = g.createLinearGradient(...from, ...to)
  for (const [at, alpha] of [[0, '00'], [0.5, '40'], [1, 'ff']] as const) light.addColorStop(at, color + alpha)
  const sides = [1, -1].map((side) => points.map(([x, y], i): [number, number] => {
    const [p, q] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const half = ((width / 2) * i * side) / points.length
    return [x - ((q[1] - p[1]) / d) * half, y + ((q[0] - p[0]) / d) * half]
  }))
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = a
  g.fillStyle = light
  g.beginPath()
  for (const at of [...sides[0], ...sides[1].reverse()]) g.lineTo(...at)
  g.fill()
  g.globalAlpha = 1
}
export function ball(g: G, x: number, y: number, r: number, color: string) {
  g.globalCompositeOperation = 'lighter'
  glow(g, x, y, r * 5.5, color, 0.9)
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#fff'
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}
const flown = (rally: Rally, field: Field, t: number, secs: number, n = 34) => Array.from({ length: n }, (_, i): [number, number] => { const { u, v } = rally.ball(t - (secs * (n - 1 - i)) / (n - 1)); return place(field, u, v) })

/* Eclipse: the sun stands in the middle of the court, with the words on it. The moon slides over it and off again, and the ball vanishes behind the moon. */

/** The words have room on the sun, also where a phone cuts off its sides. */
const sunOf = ({ w, h, tall, box }: View) => {
  const words = box('.bill')
  return { x: w / 2, y: words.y + words.h / 2, r: tall ? Math.max(w * 0.6, words.h * 0.57) : Math.min(Math.hypot(words.w * 0.4, words.h / 2) + 8, h * 0.5) }
}
/** How big the moon is, as a part of the sun. */
const MOON = 1.12
/** How far the moon is from the middle of the sun, as a part of it. It goes to and fro, and is slowest in the middle. */
function moonAt(t: number) {
  const passes = 0.625 + (t - eclipse.still) / 12
  const u = 2 * (passes - Math.floor(passes)) - 1
  return (Math.floor(passes) % 2 ? 1 : -1) * 2.2 * u * (0.3 + 0.7 * u * u)
}
function branch(g: G, x: number, y: number, angle: number, long: number, thick: number, seed: number) {
  const [x1, y1] = [x + Math.cos(angle) * long, y + Math.sin(angle) * long]
  g.lineWidth = thick
  g.beginPath()
  g.moveTo(x, y)
  g.quadraticCurveTo(lerp(x, x1, 0.5) + (chance(seed) - 0.5) * long * 0.3, lerp(y, y1, 0.5), x1, y1)
  g.stroke()
  if (thick < 1) return
  for (let i = 0; i < 3; i++) branch(g, lerp(x, x1, 0.62 + i * 0.19), lerp(y, y1, 0.62 + i * 0.19), angle + (i - 1) * 0.62 + (chance(seed + i * 7) - 0.5) * 0.7, long * (0.5 + 0.22 * chance(seed + i)), thick * 0.56, seed * 3 + i + 1)
}
function pumpkin(g: G, x: number, y: number, r: number, t: number) {
  const lit = 0.86 + 0.14 * Math.sin(t * 7 + x) * Math.sin(t * 3.1 + x)
  g.fillStyle = '#1c0802'
  g.fillRect(x - r * 0.09, y - r * 1.02, r * 0.2, r * 0.36)
  for (const [at, wide] of [[-0.62, 0.42], [0.62, 0.42], [-0.32, 0.5], [0.32, 0.5], [0, 0.46]]) {
    const skin = g.createRadialGradient(x + at * r, y - r * 0.25, 0, x + at * r, y, r * 0.95)
    skin.addColorStop(0, '#c04a0c')
    skin.addColorStop(1, '#4a1504')
    g.fillStyle = skin
    g.beginPath()
    g.ellipse(x + at * r, y, wide * r, r * 0.76, 0, 0, TAU)
    g.fill()
  }
  g.globalCompositeOperation = 'lighter'
  glow(g, x, y, r * 1.7, '#ff8a1f', 0.55 * lit)
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = `rgba(255, 214, 110, ${lit})`
  g.beginPath()
  for (const side of [-1, 1]) {
    g.moveTo(x + side * r * 0.16, y - r * 0.1)
    g.lineTo(x + side * r * 0.56, y - r * 0.1)
    g.lineTo(x + side * r * 0.4, y - r * 0.42)
  }
  g.moveTo(x - r * 0.66, y + r * 0.12)
  for (const [dx, dy] of [[-0.42, 0.26], [-0.3, 0.16], [-0.1, 0.32], [0.1, 0.2], [0.28, 0.3], [0.42, 0.18], [0.66, 0.12], [0.46, 0.46], [0.2, 0.56], [0.08, 0.46], [-0.1, 0.58], [-0.42, 0.48]]) g.lineTo(x + dx * r, y + dy * r)
  g.fill()
}
function bat(g: G, x: number, y: number, s: number, flap: number) {
  g.fillStyle = '#090201'
  g.beginPath()
  g.ellipse(x, y, s * 0.11, s * 0.2, 0, 0, TAU)
  for (const side of [-1, 1]) {
    const tip = -flap * s * 0.5
    g.moveTo(x + side * s * 0.04, y - s * 0.32)
    g.lineTo(x + side * s * 0.12, y - s * 0.12)
    g.quadraticCurveTo(x + side * s * 0.42, y - s * 0.3 + tip * 0.8, x + side * s, y + tip)
    g.quadraticCurveTo(x + side * s * 0.8, y + tip * 0.5 + s * 0.02, x + side * s * 0.72, y + s * 0.2 + tip * 0.4)
    g.quadraticCurveTo(x + side * s * 0.52, y + s * 0.02, x + side * s * 0.4, y + s * 0.24)
    g.quadraticCurveTo(x + side * s * 0.24, y + s * 0.06, x, y + s * 0.2)
    g.lineTo(x, y - s * 0.2)
  }
  g.fill()
}
const duel = new Rally(1.7, 4, 0.8, 0.7)
const eclipse: Scene = {
  still: 4.35,
  back(g, v) {
    const { w, h, tall } = v
    const { x, y, r } = sunOf(v)
    fill(g, v, [[0, '#160301'], [0.45, '#4a1205'], [0.8, '#8a2c0a'], [1, '#3a0d03']])
    stars(g, v, tall ? 60 : 160, '#ffd9a0')
    const fire = g.createRadialGradient(x, y, r * 0.94, x, y, r * 1.9)
    for (const [at, color] of [[0, '#fff0c4'], [0.03, '#ffc05a'], [0.12, 'rgba(255,128,34,.85)'], [0.35, 'rgba(222,70,14,.5)'], [1, 'rgba(150,30,5,0)']] as const) fire.addColorStop(at, color)
    g.fillStyle = fire
    g.beginPath()
    g.rect(0, 0, w, h)
    g.arc(x, y, r, 0, TAU)
    g.fill('evenodd')
    // The sky shows through the sun.
    const glass = g.createRadialGradient(x, y, 0, x, y, r)
    glass.addColorStop(0, 'rgba(50,12,3,.5)')
    glass.addColorStop(0.84, 'rgba(84,24,6,.5)')
    glass.addColorStop(1, 'rgba(255,150,50,.7)')
    g.fillStyle = glass
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fill()
    const size = tall ? w * 0.34 : Math.min(h * 0.36, w * 0.19)
    land(g, v, '#2a0803', (k) => h - size * (0.3 + 0.12 * Math.sin(k * 9 + 1) + 0.05 * Math.sin(k * 23)))
    land(g, v, '#0a0201', (k) => h - size * (0.2 + 0.3 * Math.abs(k - 0.5) ** 1.5 + 0.03 * Math.sin(k * 17)))
    g.strokeStyle = '#0a0201'
    g.lineCap = 'round'
    if (!tall) for (const side of [0, 1]) branch(g, side ? w * 0.9 : w * 0.105, h - size * 0.2, -Math.PI / 2 + (side ? -0.12 : 0.1), size * 0.62, size * 0.1, side ? 5 : 2)
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const { x, y, r } = sunOf(v)
    // It slides along a slant. Where it leaves a bit of the sun, that is the brightest.
    const slant = tall ? -1.15 : -0.72
    const off = moonAt(t)
    const cover = 1 - clamp((Math.abs(off) - MOON + 1) / 2)
    const [mx, my] = [x + Math.cos(slant) * off * r, y + Math.sin(slant) * off * r]
    const field: Field = tall ? { x0: w * 0.12, x1: w * 0.88, y0: 78, y1: h - 84, up: true } : { x0: w * 0.055, x1: w * 0.955, y0: h * 0.2, y1: h * 0.72, up: false }
    const long = tall ? w * 0.24 : clamp(h * 0.2, 90, 190)
    // Streamers of fire around the sun, the longest while the moon covers it.
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    for (let i = 0; i < 260; i++) {
      const a = (i / 260) * TAU + 0.03 * Math.sin(t * 0.6 + i * 2.3)
      const far = r * (0.07 + 0.34 * chance(i) ** 3 * (1 + 0.45 * Math.sin(t * 1.1 + i * 1.7)) + 0.05 * Math.sin(a * 5 + t * 0.4) + 0.05) * (0.5 + 0.5 * cover)
      const lean = 0.05 * Math.sin(a * 3 + t * 0.3)
      g.strokeStyle = i % 3 ? '#ff7a1c' : '#ffc76a'
      g.globalAlpha = 0.2
      for (const [k, wide] of [[1, 2], [0.6, 5]] as const) {
        g.lineWidth = wide * (r / 330)
        g.beginPath()
        g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
        g.lineTo(x + Math.cos(a + lean) * (r + far * k), y + Math.sin(a + lean) * (r + far * k))
        g.stroke()
      }
    }
    g.globalAlpha = 1
    const color = '#ffb65c'
    trail(g, flown(duel, field, t, 0.55), long * 0.13, color, 0.9)
    const { u, v: across } = duel.ball(t)
    const [bx, by] = place(field, u, across)
    if (Math.hypot(bx - x, by - y) > r || Math.hypot(bx - mx, by - my) > r * MOON) ball(g, bx, by, long * 0.062, color)
    // The moon hides whatever is behind it.
    g.globalCompositeOperation = 'source-over'
    const dark = g.createRadialGradient(x, y, 0, x, y, r)
    dark.addColorStop(0, '#0d0403')
    dark.addColorStop(1, '#050100')
    g.fillStyle = dark
    g.strokeStyle = '#ffe2ac'
    g.lineWidth = Math.max(2, r * 0.008)
    g.save()
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.clip()
    g.beginPath()
    g.arc(mx, my, r * MOON, 0, TAU)
    g.fill()
    g.stroke()
    g.restore()
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.stroke()
    // The last bit of the sun, or the first.
    const bit = Math.abs(off) - MOON + 1
    const shine = clamp(bit / 0.05) * (1 - 0.8 * clamp((bit - 0.1) / 0.5))
    if (shine) {
      const [ax, ay] = [x - Math.cos(slant) * Math.sign(off) * r, y - Math.sin(slant) * Math.sign(off) * r]
      g.globalCompositeOperation = 'lighter'
      glow(g, ax, ay, r * 0.42, '#ffd98f', 0.95 * shine)
      glow(g, ax, ay, r * 0.12, '#ffffff', shine)
      g.globalCompositeOperation = 'source-over'
    }
    const since = duel.last(t)
    const flash = (side: 0 | 1) => (since.side === side ? Math.exp(-since.ago * 5) : 0)
    const [px, py] = place(field, 0, duel.paddle(0, t))
    // The reward: this player’s paddle burns.
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i <= 46; i++) {
      const s = (i / 46) * 2 - 1
      const tongue = long * (0.24 + 0.13 * Math.sin(i * 2.4 + t * 6) + 0.09 * Math.sin(i * 5.1 - t * 9))
      const [out, along] = [tongue, s * long * 0.5 + s * tongue * 0.55]
      const [x0, y0] = tall ? [px + s * long * 0.48, py] : [px, py + s * long * 0.48]
      const [x1, y1] = tall ? [px + along, py + out] : [px - out, py + along]
      for (const [k, thick, tint] of [[1, 0.035, '#ff5a12'], [0.65, 0.05, '#ff9a35'], [0.35, 0.05, '#ffe0a0']] as const) {
        g.strokeStyle = tint
        g.globalAlpha = 0.24
        g.lineWidth = long * thick
        g.beginPath()
        g.moveTo(x0, y0)
        g.lineTo(lerp(x0, x1, k), lerp(y0, y1, k))
        g.stroke()
      }
    }
    g.globalAlpha = 1
    paddle(g, px, py, long, tall, '#ff9a35', flash(0))
    paddle(g, ...place(field, 1, duel.paddle(1, t)), long, tall, '#ff6a4a', flash(1))
    g.globalCompositeOperation = 'source-over'
    for (let i = 0; i < (tall ? 6 : 11); i++) {
      const way = i % 2 ? 1 : -1
      const k = (chance(i) + t * (0.018 + 0.014 * chance(i + 40))) % 1.2 - 0.1
      const s = (tall ? 13 : 20) * (0.7 + 1.3 * chance(i + 9))
      const high = tall ? (i % 2 ? 0.075 + 0.05 * chance(i + 3) : 0.83 + 0.05 * chance(i + 3)) : 0.07 + 0.5 * chance(i + 3)
      const at = way > 0 ? k * w : w - k * w
      // None of them flies in front of the words.
      if (Math.hypot(at - x, h * high - y) < r * 0.97 + s || (!tall && (at < w * 0.1 || at > w * 0.93))) continue
      bat(g, at, h * high + Math.sin(t * 1.4 + i) * 12, s, Math.sin(t * 9 + i * 2))
    }
    if (tall) for (const [at, big] of [[0.11, 27], [0.27, 19]]) pumpkin(g, w * at, h - big * 0.72, big, t)
    else for (const [at, big] of [[0.055, 0.056], [0.118, 0.038], [0.855, 0.06], [0.79, 0.04]]) pumpkin(g, w * at, h - h * big * 0.78 - 6, h * big, t)
  },
}

/* First snow: the ball draws the northern lights over a white field, on which the words are. */

const glide = new Rally(2.6, 8, 0.75, 0.9)
function fir(g: G, x: number, y: number, s: number, seed: number) {
  g.fillStyle = '#2a1a14'
  g.fillRect(x - s * 0.05, y - s * 0.12, s * 0.1, s * 0.14)
  for (let i = 0; i < 4; i++) {
    const [top, low, wide] = [y - s * (1 - i * 0.17), y - s * (0.62 - i * 0.18), s * (0.17 + i * 0.075)]
    g.fillStyle = i % 2 ? '#0d3a38' : '#0a302f'
    g.beginPath()
    g.moveTo(x, top)
    g.quadraticCurveTo(x + wide * 0.4, lerp(top, low, 0.7), x + wide, low)
    g.quadraticCurveTo(x, low + s * 0.05, x - wide, low)
    g.quadraticCurveTo(x - wide * 0.4, lerp(top, low, 0.7), x, top)
    g.fill()
    g.strokeStyle = 'rgba(235, 247, 255, .85)'
    g.lineWidth = s * 0.018
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(x - wide, low)
    g.quadraticCurveTo(x - wide * 0.4, lerp(top, low, 0.7), x - wide * 0.08, lerp(top, low, 0.25))
    g.stroke()
  }
  const colors = ['#ff5a5a', '#ffd766', '#6bd6ff', '#ff9ce0']
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 16; i++) {
    const k = chance(seed + i)
    const wide = s * (0.05 + 0.32 * k)
    glow(g, x + (chance(seed + i * 5) * 2 - 1) * wide * 0.8, y - s * (0.95 - 0.8 * k), s * 0.045, colors[i % 4], 1)
  }
  g.globalCompositeOperation = 'source-over'
}
const snow: Scene = {
  still: 7.1,
  back(g, v) {
    const { w, h, tall } = v
    const at = clamp(v.box('.ground').y / h, 0.1, 1)
    fill(g, v, [[0, '#04102b'], [at * 0.6, '#0c2c57'], [at, '#3f7fa6'], [1, '#3f7fa6']])
    stars(g, { ...v, h: h * at * 0.8 }, tall ? 70 : 190)
    const ground = h * at
    const m = tall ? 0.55 : 1
    land(g, v, '#28587f', (k) => ground - m * (70 + 46 * Math.sin(k * 6 + 2) + 24 * Math.sin(k * 14)))
    land(g, v, '#7fb0cf', (k) => ground - m * (26 + 24 * Math.sin(k * 5 + 0.3) + 8 * Math.sin(k * 19)))
    const trees = tall ? [[0.9, 92], [0.76, 58], [0.07, 66]] : [[0.955, 250], [0.885, 176], [0.83, 124], [0.035, 176]]
    for (const [k, s] of trees) fir(g, k * w, ground + 8 * m, s * (tall ? 1 : clamp(h / 850, 0.7, 1.15)), k * 100)
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const ground = v.box('.ground').y
    const words = v.box('.hail')
    const top = tall ? 92 : 100
    const field: Field = { x0: tall ? 18 : 34, x1: w - (tall ? 18 : 34), y0: top + (tall ? 24 : 40), y1: Math.max(top + 70, words.y - (tall ? 22 : 34)), up: false }
    const long = tall ? 62 : clamp(h * 0.15, 80, 140)
    // The reward: its light hangs where the ball has been, and sways.
    const curtain = sprite('curtain', 32, 128, (s) => {
      const c = s.createLinearGradient(0, 0, 0, 128)
      for (const [at, color] of [[0, 'rgba(150,80,255,0)'], [0.35, 'rgba(130,100,255,.5)'], [0.72, 'rgba(60,240,190,.8)'], [0.93, 'rgba(140,255,205,1)'], [1, 'rgba(140,255,205,0)']] as const) c.addColorStop(at, color)
      s.fillStyle = c
      // Soft to both sides, so that one goes over into the next.
      for (let i = 0; i < 32; i++) {
        s.globalAlpha = Math.sin(((i + 0.5) / 32) * Math.PI) ** 2
        s.fillRect(i, 0, 1, 128)
      }
    })
    g.globalCompositeOperation = 'lighter'
    const [n, secs] = [230, 7]
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1)
      const at = t - secs * (1 - k)
      const { u, v: across } = glide.ball(at)
      const [x, y] = place(field, u, across)
      const long = (tall ? 90 : 190) * (0.65 + 0.35 * Math.sin(x * 0.012 + t * 0.35 + Math.floor(at / 2.6) * 2)) * Math.min(1, (1 - k) * 5 + 0.12)
      g.globalAlpha = 0.36 * Math.min(1, k * 2.4) * (0.72 + 0.28 * Math.sin(x * 0.055 + t * 0.9))
      g.drawImage(curtain, x - w / 36 + 10 * Math.sin(y * 0.03 + t * 0.4) * (1 - k), y - long * 0.93 + 7 * Math.sin(x * 0.014 + t * 0.6), w / 18, long)
    }
    g.globalAlpha = 1
    const color = '#7dffd8'
    trail(g, flown(glide, field, t, 0.8), long * 0.11, color, 0.95)
    const { u, v: across } = glide.ball(t)
    ball(g, ...place(field, u, across), long * 0.066, color)
    g.globalCompositeOperation = 'source-over'
    shade(g, words, '#0a2648', 0.7, tall ? 26 : 44)
    const since = glide.last(t)
    for (const side of [0, 1] as const) paddle(g, ...place(field, side, glide.paddle(side, t)), long, false, side ? '#ffb27a' : '#9fd0ff', since.side === side ? Math.exp(-since.ago * 5) : 0)
    g.globalCompositeOperation = 'source-over'
    for (let i = 0; i < (tall ? 60 : 150); i++) {
      const near = chance(i + 50) ** 2
      const y = ((chance(i) + t * (0.03 + 0.05 * near)) % 1) * (ground + 30)
      const x = (((chance(i + 200) + 0.012 * Math.sin(t * (0.5 + near) + i)) % 1) + 1) % 1
      g.globalAlpha = 0.45 + 0.5 * near
      g.fillStyle = '#fff'
      g.beginPath()
      g.arc(x * w, y, 0.9 + 2.6 * near, 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
  },
}

/* Midnight: the new year in lights, over a harbour in the dark. Everything else shows only where light from the ball or a firework falls. */

const HUES = ['#ffd46b', '#ff6fb5', '#5ce8ff', '#b28cff', '#7dffb0']
const BEAT = 1.6
const party = new Rally(BEAT, 21, 0.85, 0.5)
interface Light { x: number; y: number; r: number; color: string; a: number }
const reach = ({ x, y, r, a }: Light, px: number, py: number) => a * clamp(1 - Math.hypot(px - x, py - y) / r) ** 1.4
/** What a light gives to a surface in the colour of that light. */
function cast(g: G, { x, y, r, color, a }: Light, k = 1) {
  const fill = g.createRadialGradient(x, y, 0, x, y, r)
  for (const [at, alpha] of [[0, 1], [0.22, 0.72], [0.5, 0.26], [1, 0]]) fill.addColorStop(at, color + Math.round(clamp(alpha * a * k) * 255).toString(16).padStart(2, '0'))
  return fill
}
/** `k`: how far it has got, from 0 to 1. Every third one is a willow, whose sparks hang and fall. */
function firework(g: G, x: number, y: number, r: number, k: number, n: number) {
  if (k <= 0 || k >= 1) return
  const willow = n % 3 === 2
  const color = willow ? '#ffc766' : HUES[n % 5]
  const a = Math.min(1, 1.7 * (1 - k))
  g.globalCompositeOperation = 'lighter'
  g.lineCap = g.lineJoin = 'round'
  if (k < 0.12) glow(g, x, y, r * 0.8, '#ffffff', 0.8 * (1 - k / 0.12))
  for (const [ring, hue] of [[1, color], [0.56, willow ? color : HUES[(n + 2) % 5]]] as const) {
    const sparks = Math.round((willow ? 26 : 20) * (0.6 + 0.4 * ring) + r * 0.05)
    const at = (i: number, age: number): [number, number] => {
      const angle = n + ((i + 0.5 * chance(i + n)) * TAU) / sparks
      const far = r * ring * (0.86 + 0.2 * chance(i * 3 + n)) * (1 - (1 - age) ** 3)
      return [x + Math.cos(angle) * far, y + Math.sin(angle) * far + r * (willow ? 0.75 : 0.26) * age * age]
    }
    // Long, faint tails and a bright end on each.
    for (const [long, wide, alpha] of [[willow ? 0.5 : 0.26, 0.013, 0.42], [willow ? 0.16 : 0.09, 0.02, 1]]) {
      g.strokeStyle = hue
      g.globalAlpha = a * alpha
      g.lineWidth = Math.max(1.3, r * wide)
      g.beginPath()
      for (let i = 0; i < sparks; i++) for (let j = 0; j <= 4; j++) g[j ? 'lineTo' : 'moveTo'](...at(i, Math.max(0, k - long * (1 - j / 4))))
      g.stroke()
    }
    for (let i = 0; i < sparks; i++) glow(g, ...at(i, k), r * 0.075, i % 2 ? '#ffffff' : hue, a * (k < 0.55 ? 1 : 0.35 + 0.65 * chance(i + Math.floor(k * 34))))
  }
  g.globalAlpha = 1
}
/** The digits of the year, one after the other or, on a phone, in two rows. */
function digits({ tall, event, box }: View) {
  const { x, y, w, h } = box('.year')
  const all = event.day.slice(0, 4)
  const rows = tall ? [all.slice(0, 2), all.slice(2)] : [all]
  const size = Math.min((h / rows.length) * (tall ? 1.28 : 1.36), (w / rows[0].length) * (tall ? 1.62 : 1.4))
  const base = (j: number) => y + h / 2 + (j - (rows.length - 1) / 2) * size * 0.76 + size * 0.345
  return { x: x + w / 2, rows, size, base, top: base(0) - size * 0.7, shore: base(rows.length - 1) + size * 0.035 }
}
/** All of them in one colour. The first zero is a clock. */
function year(g: G, v: View, color: string | CanvasGradient) {
  const { x, rows, size, base } = digits(v)
  g.fillStyle = g.strokeStyle = color
  g.font = `640 ${size}px 'Fraunces Variable', Georgia, serif`
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.lineCap = 'round'
  rows.forEach((row, j) => [...row].forEach((digit, i) => {
    const cx = x + (i - (row.length - 1) / 2) * size * 0.66
    if (digit !== '0' || j || i !== 1) return g.fillText(digit, cx, base(j))
    const [r, cy] = [size * 0.29, base(j) - size * 0.34]
    const line = (wide: number, ...to: [number, number][]) => {
      g.lineWidth = size * wide
      g.beginPath()
      for (const [dx, dy] of to) g.lineTo(cx + dx * r, cy + dy * r)
      g.stroke()
    }
    g.lineWidth = size * 0.055
    g.beginPath()
    g.arc(cx, cy, r, 0, TAU)
    g.stroke()
    for (let m = 0; m < 12; m++) {
      const [c, s] = [Math.cos((m * TAU) / 12), Math.sin((m * TAU) / 12)]
      line(m % 3 ? 0.012 : 0.024, [c * 0.8, s * 0.8], [c * 0.68, s * 0.68])
    }
    line(0.03, [0, 0], [0, -0.6])
    line(0.03, [0, 0], [-0.045, -0.4])
    g.beginPath()
    g.arc(cx, cy, size * 0.026, 0, TAU)
    g.fill()
  }))
}
/** What doesn’t change until the page has another size: the towers, and pictures of them and of the year. */
const harbours = new WeakMap<View, { towers: Path2D; crowd: Path2D; city: HTMLCanvasElement; gold: HTMLCanvasElement; dark: HTMLCanvasElement }>()
function harbour(v: View) {
  const { w, h, tall } = v
  const { x, size, top, shore, rows } = digits(v)
  const sharp = tall ? 2 : 1
  const picture = (draw: (g: G) => void) => {
    const made = Object.assign(document.createElement('canvas'), { width: Math.ceil(w * sharp), height: Math.ceil(shore * sharp) })
    const g = made.getContext('2d')!
    g.scale(sharp, sharp)
    draw(g)
    return made
  }
  const dice = randoms(12)
  const towers = new Path2D()
  const windows: [number, number, number][] = []
  const unit = tall ? 0.5 : 1
  for (let at = -10; at < w; ) {
    const wide = (46 + dice() * 60) * unit
    const high = size * (0.12 + 0.34 * dice() ** 1.5) * (tall ? 0.8 : 1)
    const [roof, mid] = [shore - high, at + wide / 2]
    towers.rect(at, roof, wide - 3 * unit, high)
    const kind = dice()
    if (kind < 0.3) { towers.rect(at + wide * 0.18, roof - high * 0.16, wide * 0.6, high * 0.17); towers.rect(mid - 2 * unit, roof - high * 0.4, 3 * unit, high * 0.26) }
    else if (kind < 0.5) { towers.moveTo(at, roof + 1); towers.lineTo(mid - 1.5 * unit, roof - wide * 0.6); towers.lineTo(at + wide - 3 * unit, roof + 1) }
    else if (kind < 0.62) towers.ellipse(mid - 1.5 * unit, roof + 1, wide * 0.36, wide * 0.36, 0, Math.PI, TAU)
    for (let px = at + 8 * unit; px < at + wide - 12 * unit; px += 10 * unit) for (let py = roof + 9 * unit; py < shore - 10 * unit; py += 13 * unit) if (dice() > 0.8) windows.push([px, py, dice()])
    at += wide
  }
  const crowd = new Path2D()
  const disc = (x: number, y: number, r: number) => { crowd.moveTo(x + r, y); crowd.arc(x, y, r, 0, TAU) }
  const person = (x: number, y: number, r: number, arms: number[]) => {
    crowd.moveTo(x + r * 0.84, y)
    crowd.ellipse(x, y, r * 0.84, r, 0, 0, TAU)
    crowd.rect(x - r * 0.34, y + r * 0.6, r * 0.68, r)
    crowd.roundRect(x - r * 1.75, y + r * 1.3, r * 3.5, r * 7, r * 1.1)
    for (const side of arms) {
      const [sx, sy, hx, hy] = [x + side * r * 1.4, y + r * 1.9, x + side * r * (1.7 + 0.9 * dice()), y - r * (1 + dice())]
      crowd.moveTo(sx - r * 0.34, sy)
      crowd.lineTo(hx - r * 0.2, hy)
      crowd.lineTo(hx + r * 0.2, hy)
      crowd.lineTo(sx + r * 0.34, sy)
      disc(hx, hy, r * 0.32)
    }
  }
  const head = tall ? 8 : 11
  for (let at = -10; at < w + 20; at += head * (2 + 1.7 * dice())) {
    const r = head * (0.85 + 0.3 * dice())
    const y = h - r * (1.3 + 1.7 * dice())
    const luck = dice()
    person(at, y, r, luck < 0.12 ? [-1] : luck < 0.24 ? [1] : [])
    // A child on its shoulders.
    if (luck > 0.9) person(at, y - r * 2.5, r * 0.62, [-1, 1])
  }
  const gold = picture((g) => {
    const light = g.createLinearGradient(x - (rows[0].length * size) / 3, top, x + (rows[0].length * size) / 3, shore)
    for (const [at, color] of [[0, '#fff0b8'], [0.3, '#ffc14d'], [0.55, '#ff7fb8'], [0.78, '#c78bff'], [1, '#6fe3ff']] as const) light.addColorStop(at, color)
    year(g, v, light)
  })
  const dark = picture((g) => year(g, v, '#04041a'))
  const city = picture((g) => {
    g.fillStyle = '#060519'
    g.fill(towers)
    for (const [px, py, luck] of windows) {
      g.fillStyle = luck > 0.3 ? '#ffd46b' : '#ff9fd0'
      g.globalAlpha = 0.2 + 0.5 * luck
      g.fillRect(px, py, 3.4 * unit, 5 * unit)
    }
  })
  return { towers, crowd, city, gold, dark }
}
const midnight: Scene = {
  still: BEAT * 2.86,
  back(g, v) {
    fill(g, v, [[0, '#03031a'], [0.6, '#0b0729'], [1, '#04041a']])
    stars(g, v, v.tall ? 60 : 150)
    harbours.set(v, harbour(v))
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const { towers, crowd, city, gold, dark } = harbours.get(v)!
    const { size, top, shore } = digits(v)
    const long = tall ? 70 : clamp(h * 0.16, 72, 150)
    const [edge, r] = [tall ? 14 : 34, long * 0.075]
    const field: Field = { x0: edge, x1: w - edge, y0: top + long * 0.3, y1: shore - long * 0.62, up: false }
    // The ball meets the front of a paddle.
    const inner = { ...field, x0: edge + long * 0.065 + r, x1: w - edge - long * 0.065 - r }
    const { n, ago } = party.last(t)
    const at = party.ball(t)
    const [x, y] = place(inner, at.u, at.v)
    const lamp: Light = { x, y, r: tall ? w * 0.62 : w * 0.3, color: '#ffb648', a: 1 }

    // Each hit sets off two: one where it was, and one that goes up on the same side.
    const shows = [0, 1, 2].flatMap((i) => {
      const [hit, gone] = [party.last(t - i * BEAT), ago + i * BEAT]
      const inward = hit.side ? -1 : 1
      const [fx, fy] = place(field, hit.side, hit.v)
      const sx = (hit.side ? w : 0) + inward * w * (0.14 + 0.24 * chance(hit.n + 5))
      const sy = lerp(Math.min(top, v.box('.year').y + size * 0.2), top + size * (tall ? 0.55 : 0.32), chance(hit.n + 77))
      return [
        { x: fx + inward * long * 0.75, y: fy, r: long * 1.35, k: gone / 1.5, n: Math.abs(hit.n) * 3 },
        { x: sx, y: sy, r: (tall ? 84 : clamp(w * 0.13, 120, 230)) * (0.8 + 0.4 * chance(hit.n)), k: (gone - 0.5) / 2.3, n: Math.abs(hit.n) * 2 + 1 },
      ]
    })
    const lights = [lamp, ...shows.filter(({ k }) => k > 0 && k < 1).map(({ x, y, r, k, n }): Light => ({ x, y, r: r * 2.2, color: n % 3 === 2 ? '#ffc766' : HUES[n % 5], a: Math.min(1, k * 14) * (1 - k) ** 2.2 }))]

    // The air around a light glows, and the digits throw their shadow into it.
    g.globalCompositeOperation = 'lighter'
    for (const { x, y, r, color, a } of lights) glow(g, x, y, r * 1.3, color, 0.62 * a)
    glow(g, x, y, lamp.r * 1.5, '#ff7a2e', 0.6)
    g.globalCompositeOperation = 'source-over'
    for (let i = 1; i <= 10; i++) {
      const s = 1 + i * (tall ? 0.011 : 0.016)
      g.globalAlpha = 0.2
      g.drawImage(dark, x * (1 - s), y * (1 - s), w * s, shore * s)
    }
    g.globalAlpha = 1
    g.drawImage(city, 0, 0, w, shore)
    g.globalCompositeOperation = 'lighter'
    for (const light of lights) {
      g.fillStyle = cast(g, light, 0.3)
      g.fill(towers)
    }

    // The water carries all the lights on.
    g.globalCompositeOperation = 'source-over'
    const water = g.createLinearGradient(0, shore, 0, h)
    water.addColorStop(0, '#0b0a30')
    water.addColorStop(0.45, '#050419')
    water.addColorStop(1, '#0d0b33')
    g.fillStyle = water
    g.fillRect(0, shore, w, h - shore)
    g.globalCompositeOperation = 'lighter'
    const deep = Math.min(h - shore, size * 0.55)
    const sharp = gold.height / shore
    const slices = Math.round(deep / 2.5)
    for (let i = 0; i < slices; i++) {
      const k = i / slices
      g.globalAlpha = 0.42 * (1 - k) ** 1.3
      g.drawImage(gold, 0, (shore - (k + 1 / slices) * size * 0.75) * sharp, gold.width, ((size * 0.75) / slices) * sharp, (Math.sin(i * 0.55 + t * 2.1) + 0.6 * Math.sin(i * 0.23 - t * 1.3)) * (1 + 7 * k), shore + k * deep, w, deep / slices + 0.5)
    }
    for (const light of lights) for (let i = 0; i < 30; i++) {
      const k = (i + 1) / 30
      const wide = light.r * (0.1 + 0.34 * k) * (0.65 + 0.35 * Math.sin(t * 2.6 + i * 1.9))
      g.fillStyle = light.color
      g.globalAlpha = 0.5 * light.a * (1 - k) * clamp(1.3 - (shore - light.y) / size)
      g.fillRect(light.x - wide / 2 + Math.sin(t * 1.7 + i * 2.3) * light.r * 0.05, shore + k ** 1.4 * (h - shore) * 0.8, wide, 1 + 2.4 * k)
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    shade(g, tall ? { ...v.box('.words'), x: 0, w } : v.box('.words'), '#04041a', 0.62, tall ? 24 : 70)

    // Those who watch it from the other shore, with the light on the water behind them.
    g.globalCompositeOperation = 'lighter'
    for (const light of lights) glow(g, light.x, h + light.r * 0.1, light.r * 0.75, light.color, 0.5 * light.a)
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = '#02020e'
    g.fill(crowd)

    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 0.82
    g.drawImage(gold, 0, 0, w, shore)
    g.globalAlpha = 1
    g.globalCompositeOperation = 'lighter'
    year(g, v, cast(g, { ...lamp, r: lamp.r * 0.8 }, 0.55))

    for (const { x, y, r, k, n } of shows) {
      firework(g, x, y, r, k, n)
      // On its way up.
      if (k < 0 && k > -0.18) trail(g, Array.from({ length: 12 }, (_, i): [number, number] => { const q = clamp(1 + k / 0.18 - (11 - i) * 0.02); return [x + 12 * (1 - q) ** 2, lerp(shore, y, 1 - (1 - q) ** 2)] }), 5, '#ffe2a0', 0.9)
    }

    // Confetti glitters where the light is.
    g.globalCompositeOperation = 'source-over'
    for (let i = 0; i < (tall ? 90 : 240); i++) {
      const px = (chance(i + 99) + 0.02 * Math.sin(t * 1.2 + i)) * w
      const py = ((chance(i) + t * (0.03 + 0.04 * chance(i + 30))) % 1) * shore
      const turn = Math.sin(t * 3 + i)
      g.globalAlpha = clamp(lights.reduce((sum, light) => sum + 1.5 * reach(light, px, py), 0.05))
      g.save()
      g.translate(px, py)
      g.rotate(t * (1 + chance(i)) + i)
      g.scale(1, turn)
      g.fillStyle = turn > 0.75 ? '#ffffff' : HUES[i % 5]
      g.fillRect(-4, -2.5, 8, 5)
      g.restore()
    }

    // A paddle waits in the dark, and hurries to where the ball will be.
    for (const side of [0, 1] as const) {
      const k = t / BEAT
      const from = Math.floor((k - side) / 2) * 2 + side
      const [was, next] = [party.last((from + 0.5) * BEAT).v, party.last((from + 2.5) * BEAT).v]
      const calm = lerp(was, next, 0.35)
      const q = k - from
      const [px, py] = place(field, side, q < 1 ? lerp(was, calm, ease(clamp((q - 0.1) / 0.8))) : lerp(calm, next, ease(clamp((q - 1.25) / 0.7))))
      const own = side ? '#ff6fb5' : '#7fb4ff'
      const lit = clamp(lights.reduce((sum, light) => sum + reach({ ...light, r: light.r * (tall ? 0.7 : 0.9) }, px, py), 0) * 1.3)
      g.globalCompositeOperation = 'lighter'
      for (const i of [-0.36, -0.12, 0.12, 0.36]) glow(g, px, py + i * long, long * 0.5, own, 0.8 * lit)
      g.beginPath()
      g.roundRect(px - long * 0.065, py - long / 2, long * 0.13, long, long * 0.065)
      for (const light of lights) {
        g.fillStyle = cast(g, { ...light, r: light.r * (tall ? 0.7 : 0.9), color: light === lamp ? '#fffaf2' : light.color }, 1.5)
        g.fill()
      }
    }
    trail(g, flown(party, inner, t, 0.45), r * 2, '#ffd46b')
    g.globalCompositeOperation = 'lighter'
    glow(g, x, y, r * 10, '#ffb648', 0.6)
    ball(g, x, y, r, '#fff0c0')
  },
}

/* Perseids: they rain down across the sky. The one that the paddle hits flies back as its ball. */

const HEAT = '#ffc766'
/** How much of a meteor or its tail there is where words are: nothing behind them, and all of it further away. */
const beside = (words: Box[], x: number, y: number) => Math.min(...words.map((b) => clamp(Math.hypot(Math.max(b.x - x, x - b.x - b.w, 0), Math.max(b.y - y, y - b.y - b.h, 0)) / 60)))
/** A meteor with its tail behind it. `dx`, `dy`: which way it goes. */
function streak(g: G, words: Box[], x: number, y: number, dx: number, dy: number, long: number, wide: number, a: number, color = '#dcd6ff') {
  const d = Math.hypot(dx, dy)
  const [ux, uy] = [dx / d, dy / d]
  const tail = g.createLinearGradient(x, y, x - ux * long, y - uy * long)
  for (let k = 0; k <= 1; k += 0.05) {
    const bright = (k < 0.25 ? lerp(1, 0.4, k * 4) : 0.4 * (1 - k) / 0.75) * beside(words, x - ux * long * k, y - uy * long * k)
    tail.addColorStop(Math.min(1, k), `${color}${Math.round(255 * clamp(bright)).toString(16).padStart(2, '0')}`)
  }
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha = clamp(a)
  g.fillStyle = tail
  g.beginPath()
  g.moveTo(x - uy * wide, y + ux * wide)
  g.arc(x, y, wide, Math.atan2(ux, -uy), Math.atan2(-ux, uy), true)
  g.lineTo(x - ux * long, y - uy * long)
  g.fill()
  g.globalAlpha = 1
  glow(g, x, y, wide * 6, color, a * 0.9 * beside(words, x, y))
}
const SLOPE = 0.66
const perseids: Scene = {
  still: 1.02,
  back(g, v) {
    const { w, h, tall } = v
    fill(g, v, [[0, '#060726'], [0.4, '#1c1557'], [0.72, '#5a3590'], [0.9, '#c06a9a'], [1, '#ffb48a']])
    stars(g, v, tall ? 150 : 420)
    // The Milky Way.
    const dice = randoms(31)
    g.globalCompositeOperation = 'lighter'
    const across = () => { const k = dice() * 1.4 - 0.2; const off = (dice() + dice() + dice() - 1.5) * 0.17; return [w * (k + off * 0.4), h * (0.92 - k * 0.95 + off)] }
    for (let i = 0; i < 70; i++) { const [x, y] = across(); glow(g, x, y, (tall ? 90 : 170) * (0.5 + dice()), ['#6a5cff', '#b06cff', '#4b8cff'][i % 3], 0.09) }
    g.fillStyle = '#fff'
    for (let i = 0; i < (tall ? 380 : 1300); i++) { const [x, y] = across(); g.globalAlpha = 0.15 + 0.6 * dice() ** 2; g.fillRect(x, y, 0.8 + dice(), 0.8 + dice()) }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    const size = tall ? w * 0.3 : h * 0.2
    const peak = (seed: number, sharp: number) => (k: number) => { let y = 0; for (let i = 1; i < 6; i++) y += Math.abs(Math.sin(k * sharp * i + seed * i)) / i; return y / 2 }
    land(g, v, '#4a2c7e', (k) => h - size * (0.35 + 0.62 * peak(1, 4)(k)))
    land(g, v, '#2a1a58', (k) => h - size * (0.2 + 0.5 * peak(3, 5)(k)))
    land(g, v, '#0c0828', (k) => h - size * (0.24 + 0.05 * Math.sin(k * 8) + 0.03 * Math.sin(k * 21)))
    // Two who watch, beside their tent.
    const [x, y, s] = [w * (tall ? 0.24 : 0.3), h - size * (tall ? 0.2 : 0.23), tall ? 15 : 26]
    glow(g, x, y - s * 0.4, s * 3.4, '#ffb65c', 0.5)
    g.fillStyle = '#ffb65c'
    g.beginPath()
    g.moveTo(x - s * 1.5, y + 2)
    g.lineTo(x, y - s * 1.6)
    g.lineTo(x + s * 1.5, y + 2)
    g.fill()
    g.fillStyle = '#0c0828'
    g.beginPath()
    g.moveTo(x - s * 0.34, y + 3)
    g.lineTo(x, y - s * 0.95)
    g.lineTo(x + s * 0.34, y + 3)
    g.fill()
    g.strokeStyle = '#0c0828'
    g.lineCap = g.lineJoin = 'round'
    for (const at of [-4.1, -2.9]) {
      const to = (dx: number, dy: number): [number, number] => [x + (at + dx) * s, y - dy * s]
      g.lineWidth = s * 0.3
      g.beginPath()
      g.moveTo(...to(-0.18, 0.82))
      g.lineTo(...to(0, 0.1))
      g.lineTo(...to(0.5, 0.42))
      g.lineTo(...to(0.72, 0))
      g.stroke()
      g.lineWidth = s * 0.14
      g.beginPath()
      g.moveTo(...to(-0.16, 0.78))
      g.lineTo(...to(-0.5, 0))
      if (at < -4) { g.moveTo(...to(-0.14, 0.8)); g.lineTo(...to(0.42, 1.3)) }
      g.stroke()
      g.beginPath()
      g.arc(...to(-0.2, 1.24), s * 0.24, 0, TAU)
      g.fill()
    }
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const steep = tall ? 1.5 : SLOPE
    const words = [v.box('.hail'), v.box('.words')]
    for (let i = 0; i < (tall ? 14 : 26); i++) {
      const near = chance(i + 4)
      const round = 2.2 + 3.4 * chance(i)
      const k = (t + round * chance(i + 60)) % round
      const flight = 0.75 + 0.6 * (1 - near)
      if (k > flight) continue
      const n = Math.floor((t + round * chance(i + 60)) / round)
      const from = (0.15 + 1.25 * chance(n * 7 + i)) * w
      const go = (k / flight) * (tall ? 1.1 * h : 0.95 * w)
      const x = from - go * (tall ? 1 / steep : 1)
      const y = -40 + go * (tall ? 1 : steep)
      streak(g, words, x, y, -1, steep, (tall ? 150 : 330) * (0.5 + near), 1.1 + 2.5 * near, Math.sin((k / flight) * Math.PI) * 0.9)
    }
    // One comes in every few seconds, and goes back as the ball.
    const [px, long] = tall ? [w * 0.5, w * 0.24] : [Math.max(34, w * 0.03), clamp(h * 0.2, 90, 180)]
    const round = 3
    const turn = Math.floor(t / round)
    const k = t / round - turn
    const meet = (n: number): [number, number] => (tall ? [w * (0.16 + 0.42 * chance(n)), h - 64] : [px, h * (0.44 + 0.3 * chance(n))])
    const [mx, my] = meet(turn)
    const [nx, ny] = meet(turn + 1)
    const HIT = 0.36
    const reach = tall ? h * 1.1 : w * 0.8
    const come = (q: number): [number, number] => [mx + (q * reach) / (tall ? steep : 1), my - q * reach * (tall ? 1 : steep)]
    const back = (q: number): [number, number] => (tall ? [mx + q * w * 0.5, my - q * h * 1.05] : [mx + q * w * 1.05, my - q * h * (0.5 + 0.35 * chance(turn + 9)) + Math.sin(q * Math.PI) * h * 0.05])
    if (k < HIT) {
      const [x, y] = come(1 - k / HIT)
      streak(g, words, x, y, -1, steep, tall ? 260 : 460, tall ? 5 : 8, 1, HEAT)
    } else {
      const q = (k - HIT) / (1 - HIT)
      const points = Array.from({ length: 30 }, (_, i) => back(Math.max(0, q - (29 - i) * 0.006)))
      const there = beside(words, ...back(q))
      trail(g, points, long * 0.13 * there, HEAT, there)
      // The reward: it throws sparks.
      for (let i = 0; i < 70; i++) {
        const old = chance(i) * 0.3
        if (q - old < 0) continue
        const [x, y] = back(q - old)
        const off = (chance(i + 31) - 0.5) * long * 1.5 * (old / 0.3)
        glow(g, x + off, y + Math.abs(off) * 0.4 + old * 60, long * 0.05, '#ffd98a', (1 - old / 0.3) * (0.6 + 0.4 * Math.sin(t * 20 + i)) * beside(words, x + off, y))
      }
      if (there) ball(g, ...back(q), long * 0.068 * there, HEAT)
    }
    const move = ease(clamp((k - HIT - 0.06) / (1 - HIT - 0.1)))
    paddle(g, lerp(mx, nx, move) + (tall ? 0 : -long * 0.1), lerp(my, ny, move) + (tall ? long * 0.1 : 0), long, tall, '#8fb8ff', k >= HIT ? Math.exp(-(k - HIT) * 12) : 0)
    g.globalCompositeOperation = 'source-over'
    for (const box of words) shade(g, box, '#1a1150', 0.4, tall ? 60 : 150)
  },
}

/* Any other holiday: a rally in its colour. */

const plain: Scene = {
  still: 1.2,
  back(g, v) {
    fill(g, v, [[0, '#04060d'], [1, '#0b1a33']])
    stars(g, v, 200)
    glow(g, v.w * 0.75, v.h * 0.4, v.w * 0.5, v.event.color, 0.35)
  },
  front(g, v, t) {
    const field: Field = { x0: 30, x1: v.w - 30, y0: v.h * 0.15, y1: v.h * 0.85, up: false }
    const long = clamp(v.h * 0.18, 70, 160)
    trail(g, flown(duel, field, t, 0.5), long * 0.12, v.event.color)
    const { u, v: across } = duel.ball(t)
    ball(g, ...place(field, u, across), long * 0.065, v.event.color)
    for (const side of [0, 1] as const) paddle(g, ...place(field, side, duel.paddle(side, t)), long, false, side ? v.event.color : '#7fb4ff')
    g.globalCompositeOperation = 'source-over'
    shade(g, v.box('.bill'), '#04060d', 0.8)
  },
}

const SCENES: Record<string, Scene> = { halloween: eclipse, christmas: snow, 'new-year': midnight, perseids, valentines, thanksgiving, easter, 'st-patricks': moonbow }

/** Draw the holiday behind its words, in `root`. It stands still until it is told to `play`. */
export function draw(root: HTMLElement, canvas: HTMLCanvasElement, event: Event) {
  const scene = SCENES[event.id] ?? plain
  const g = canvas.getContext('2d')!
  const back = document.createElement('canvas')
  let view: View | undefined
  let t = scene.still
  let last = 0
  let frame = 0
  function size() {
    const { width: w, height: h, left, top } = root.getBoundingClientRect()
    if (!w || !h) return
    const sharp = Math.min(w < 700 ? 2 : 1.5, devicePixelRatio || 1)
    for (const c of [canvas, back]) Object.assign(c, { width: Math.round(w * sharp), height: Math.round(h * sharp) })
    const boxes = new Map<string, Box>()
    const box = (of: string) => {
      if (!boxes.has(of)) { const at = root.querySelector(of)?.getBoundingClientRect(); boxes.set(of, at ? { x: at.left - left, y: at.top - top, w: at.width, h: at.height } : { x: 0, y: h, w, h: 0 }) }
      return boxes.get(of)!
    }
    view = { w, h, tall: w < 700 && h > w, box, event }
    const b = back.getContext('2d')!
    b.setTransform(sharp, 0, 0, sharp, 0, 0)
    scene.back(b, view)
    paint()
  }
  function paint() {
    if (!view) return
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    g.drawImage(back, 0, 0)
    g.setTransform(canvas.width / view.w, 0, 0, canvas.width / view.w, 0, 0)
    scene.front(g, view, t)
    // The line at the top stays easy to read.
    const top = g.createLinearGradient(0, 0, 0, 110)
    for (const [at, a] of [[0, 0.7], [0.6, 0.62], [1, 0]]) top.addColorStop(at, `rgba(${scene.top ?? '4, 4, 14'}, ${a})`)
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = top
    g.fillRect(0, 0, view.w, 110)
  }
  function step(now: number) {
    frame = requestAnimationFrame(step)
    t += Math.min(0.05, (now - last) / 1000)
    last = now
    paint()
  }
  const sizes = new ResizeObserver(size)
  sizes.observe(root)
  size()
  void document.fonts.ready.then(size)
  const play = (go: boolean) => {
    cancelAnimationFrame(frame)
    last = performance.now()
    if (go) frame = requestAnimationFrame(step)
  }
  return { play, stop: () => { play(false); sizes.disconnect() } }
}

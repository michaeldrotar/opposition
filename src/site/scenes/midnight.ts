import { randoms } from '../../core/sim'
import { at, ball, chance, clamp, dot, fill, from, glow, line, place, shade, shift, shine, stars, TAU, wrap, type Field, type G, type Point, type Scene, type View } from './pen'
import { Rally } from './rally'

/* Midnight: the new year in lights. Every hit sets off a firework, which lights it up. */

const HUES = ['#ffd46b', '#ff6fb5', '#5ce8ff', '#b28cff', '#7dffb0']
const GOLD = HUES[0]
const BEAT = 1.15
const rally = new Rally(BEAT, 21, 0.85, 0.5)

/** `k`: how far it has got, from 0 to 1. */
function firework(g: G, x: number, y: number, r: number, k: number, hue: number, turn: number) {
  if (k <= 0 || k >= 1) return
  const color = HUES[wrap(hue, 5)]
  const open = 1 - (1 - k) ** 3
  const a = Math.min(1, 1.5 * (1 - k))
  glow(g, x, y, r * 1.5, color, 0.5 * a)
  const n = Math.round(16 + r * 0.09)
  for (let i = 0; i < n; i++) {
    const angle = turn + (i * TAU) / n
    const far = r * open * (i % 2 ? 1 : 0.68)
    const [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far + r * 0.22 * k * k]
    const start = 0.25 + 0.55 * k
    g.globalAlpha = a
    line(g, [[x + dx * start, y + dy * start], [x + dx, y + dy]], color, Math.max(1.6, r * 0.018))
    glow(g, x + dx, y + dy, r * 0.075, i % 2 ? '#ffffff' : color, a)
  }
}
function clock(g: G, x: number, y: number, size: number, paint: string | CanvasGradient) {
  const r = size * 0.29
  const hand = (turn: number, start: number, end: number, wide: number) => line(g, [start, end].map((k): Point => [x + Math.cos(turn) * r * k, y + Math.sin(turn) * r * k]), paint, size * wide)
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.strokeStyle = paint
  g.lineWidth = size * 0.055
  g.stroke()
  for (let m = 0; m < 12; m++) hand((m * TAU) / 12, 0.8, 0.68, m % 3 ? 0.012 : 0.024)
  g.lineCap = g.lineJoin = 'round'
  line(g, [[x, y - r * 0.6], [x, y], [x - r * 0.045, y - r * 0.4]], paint, size * 0.03)
  dot(g, x, y, size * 0.026, paint)
}
/** The digits of the year, one after the other or, on a phone, in two rows. The first zero is a clock. */
function year(g: G, v: View, lit: number) {
  const { x, y, w, h } = v.box('.year')
  const gold = shift(g, [x, y], [x + w, y + h], [[0, '#fff0b8'], [0.3, '#ffc14d'], [0.55, '#ff7fb8'], [0.78, '#c78bff'], [1, '#6fe3ff']])
  const digits = v.event.day.slice(0, 4)
  const rows = v.tall ? [digits.slice(0, 2), digits.slice(2)] : [digits]
  const size = Math.min((h / rows.length) * (v.tall ? 1.28 : 1.36), (w / rows[0].length) * (v.tall ? 1.62 : 1.4))
  g.font = `640 ${size}px 'Fraunces Variable', Georgia, serif`
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  rows.forEach((row, j) => [...row].forEach((digit, i) => {
    const cx = x + w / 2 + (i - (row.length - 1) / 2) * size * 0.66
    const base = y + h / 2 + (j - (rows.length - 1) / 2) * size * 0.76 + size * 0.345
    for (const [paint, a] of [['#2b1a5c', 1], [gold, lit]] as const) {
      g.globalAlpha = a
      g.fillStyle = paint
      if (digit === '0' && !j && i === 1) clock(g, cx, base - size * 0.34, size, paint)
      else g.fillText(digit, cx, base)
    }
  }))
  g.globalAlpha = 1
}

export const midnight: Scene = {
  still: 2.75,
  back(g, v) {
    const { w, h, tall } = v
    fill(g, v, [[0, '#05051a'], [0.5, '#140b38'], [0.85, '#3a1250'], [1, '#160824']])
    stars(g, v, tall ? 70 : 170)
    const dice = randoms(12)
    for (const [color, high, near] of [['#1d0d3a', 0.3, 0], ['#0b0619', 0.2, 1]] as const) {
      for (let x = -20 * near; x < w; ) {
        const wide = (tall ? 22 : 44) + dice() * (tall ? 26 : 58)
        const tower = h * high * (0.35 + 0.75 * dice()) * (tall ? 0.42 : 0.8)
        g.fillStyle = color
        g.fillRect(x, h - tower, wide + 1, tower)
        if (dice() > 0.72) g.fillRect(x + wide / 2 - 1, h - tower * 1.25, 2, tower * 0.3)
        for (let i = 0; near && i < 26; i++) {
          g.fillStyle = dice() > 0.3 ? GOLD : '#ff9fd0'
          g.globalAlpha = 0.25 + 0.6 * dice()
          if (dice() > 0.45) g.fillRect(x + 6 + Math.floor((dice() * (wide - 14)) / 8) * 8, h - tower + 8 + Math.floor((dice() * tower) / 11) * 11, 3, 4)
        }
        g.globalAlpha = 1
        x += wide
      }
    }
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const { y, h: high } = v.box('.year')
    const words = v.box('.words')
    const side = tall ? 16 : 34
    const field: Field = { x0: side, x1: w - side, y0: y + high * 0.06, y1: y + high * 0.92, up: false }
    const long = tall ? 74 : clamp(h * 0.17, 80, 160)
    const hits = [0, 1, 2, 3].map((i) => ({ ...rally.last(t - i * BEAT), ago: rally.last(t).ago + i * BEAT }))
    // The light of the last hits.
    year(g, v, clamp(0.55 + hits.slice(0, 3).reduce((sum, { ago }) => sum + 0.75 * Math.exp(-ago * 1.3) * clamp(ago * 6), 0)))
    // One goes off in the sky with every hit, and one where it was.
    g.lineCap = 'round'
    shine(g, () => hits.forEach(({ n, side, v: across, ago }, i) => {
      const [hx, hy] = place(field, side, across)
      firework(g, hx + (side ? -1 : 1) * long * 0.6, hy, long * 2.1, ago / 2.1, n, n)
      const [sx, sy] = [chance(n + 5), chance(n + 77)]
      firework(g, w * (0.12 + 0.76 * sx), y + high * (0.02 + 0.6 * sy), (tall ? 90 : 210) * (0.7 + 0.5 * sy), (ago - 0.2) / 2.6, n + 2, n * 2 + i)
    }))
    rally.trail(g, field, t, 0.4, long * 0.13, GOLD)
    ball(g, ...rally.ball(field, t), long * 0.068, GOLD)
    rally.paddles(g, field, t, long, ['#7fb4ff', '#ff6fb5'], 4)
    shade(g, { ...words, x: 0, w }, '#0d0726', 0.84, tall ? 36 : 90)
    for (let i = 0; i < (tall ? 34 : 90); i++) {
      const fall = h * ((chance(i) + t * (0.035 + 0.04 * chance(i + 30))) % 1)
      const px = (chance(i + 99) + 0.02 * Math.sin(t * 1.2 + i)) * w
      if (from(words, px, fall) > 10) at(g, px, fall, t * (1 + chance(i)) + i, [1, Math.sin(t * 3 + i)], () => {
        g.fillStyle = HUES[i % 5]
        g.fillRect(-4, -2.5, 8, 5)
      })
    }
  },
}

import { randoms } from '../../core/sim'
import { along, ball, chance, clamp, dot, ease, fill, from, glow, land, lerp, line, paddle, shade, shape, shift, shine, stars, trail, type Box, type G, type Point, type Scene } from './pen'

/* Perseids: they rain down across the sky. The one that the paddle hits flies back as its ball. */

const HEAT = '#ffc766'
const NEAR = '#0c0828'
/** Seconds from one that is hit to the next, and when on that way it is. */
const ROUND = 3
const HIT = 0.36
/** How much of a meteor or its tail there is where words are: nothing behind them, and all of it further away. */
const beside = (words: Box[], x: number, y: number) => clamp(Math.min(...words.map((box) => from(box, x, y))) / 60)
/** A meteor with its tail behind it, falling to the left. */
function streak(g: G, words: Box[], x: number, y: number, steep: number, long: number, wide: number, a: number, color = '#dcd6ff') {
  const d = Math.hypot(1, steep)
  const [ux, uy] = [-1 / d, steep / d]
  const [ex, ey] = [x - ux * long, y - uy * long]
  const tail = along(20, (k) => {
    const bright = (k < 0.25 ? lerp(1, 0.4, k * 4) : 0.4 * (1 - k) / 0.75) * beside(words, lerp(x, ex, k), lerp(y, ey, k))
    return [k, Math.round(255 * clamp(bright))]
  }).map(([k, light]) => [k, `${color}${light.toString(16).padStart(2, '0')}`] as const)
  g.globalAlpha = clamp(a)
  g.fillStyle = shift(g, [x, y], [ex, ey], tail)
  g.beginPath()
  g.arc(x, y, wide, Math.atan2(ux, -uy), Math.atan2(-ux, uy), true)
  g.lineTo(ex, ey)
  g.fill()
  glow(g, x, y, wide * 6, color, a * 0.9 * beside(words, x, y))
}

export const perseids: Scene = {
  still: 1.02,
  back(g, v) {
    const { w, h, tall } = v
    fill(g, v, [[0, '#060726'], [0.4, '#1c1557'], [0.72, '#5a3590'], [0.9, '#c06a9a'], [1, '#ffb48a']])
    stars(g, v, tall ? 150 : 420)
    // The Milky Way.
    const dice = randoms(31)
    const across = (): Point => { const k = dice() * 1.4 - 0.2; const off = (dice() + dice() + dice() - 1.5) * 0.17; return [w * (k + off * 0.4), h * (0.92 - k * 0.95 + off)] }
    shine(g, () => {
      for (let i = 0; i < 70; i++) glow(g, ...across(), (tall ? 90 : 170) * (0.5 + dice()), ['#6a5cff', '#b06cff', '#4b8cff'][i % 3], 0.09)
      g.fillStyle = '#fff'
      for (let i = 0; i < (tall ? 380 : 1300); i++) { const at = across(); g.globalAlpha = 0.15 + 0.6 * dice() ** 2; g.fillRect(...at, 0.8 + dice(), 0.8 + dice()) }
      g.globalAlpha = 1
    })
    const size = tall ? w * 0.3 : h * 0.2
    const peak = (seed: number, k: number) => [1, 2, 3, 4, 5].reduce((sum, i) => sum + Math.abs(Math.sin(k * i + seed * i)) / i, 0) / 2
    land(g, v, '#4a2c7e', (k) => h - size * (0.35 + 0.62 * peak(1, k * 4)))
    land(g, v, '#2a1a58', (k) => h - size * (0.2 + 0.5 * peak(3, k * 5)))
    land(g, v, NEAR, (k) => h - size * (0.24 + 0.05 * Math.sin(k * 8) + 0.03 * Math.sin(k * 21)))
    // Two who watch, beside their tent.
    const [x, y, s] = [w * (tall ? 0.24 : 0.3), h - size * (tall ? 0.2 : 0.23), tall ? 15 : 26]
    glow(g, x, y - s * 0.4, s * 3.4, '#ffb65c', 0.5)
    shape(g, [[x - s * 1.5, y + 2], [x, y - s * 1.6], [x + s * 1.5, y + 2]], '#ffb65c')
    shape(g, [[x - s * 0.34, y + 3], [x, y - s * 0.95], [x + s * 0.34, y + 3]], NEAR)
    g.lineCap = g.lineJoin = 'round'
    for (const at of [-4.1, -2.9]) {
      const limb = (wide: number, ...points: Point[]) => line(g, points.map(([dx, dy]) => [x + (at + dx) * s, y - dy * s]), NEAR, s * wide)
      limb(0.3, [-0.18, 0.82], [0, 0.1], [0.5, 0.42], [0.72, 0])
      limb(0.14, [-0.16, 0.78], [-0.5, 0])
      if (at < -4) limb(0.14, [-0.14, 0.8], [0.42, 1.3])
      dot(g, x + (at - 0.2) * s, y - 1.24 * s, s * 0.24, NEAR)
    }
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const steep = tall ? 1.5 : 0.66
    const words = [v.box('.hail'), v.box('.words')]
    shine(g, () => {
      for (let i = 0; i < (tall ? 14 : 26); i++) {
        const near = chance(i + 4)
        const round = 2.2 + 3.4 * chance(i)
        const n = t / round + chance(i + 60)
        const k = ((n % 1) * round) / (0.75 + 0.6 * (1 - near))
        if (k > 1) continue
        const go = k * (tall ? 1.1 * h : 0.95 * w)
        const x = (0.15 + 1.25 * chance(Math.floor(n) * 7 + i)) * w - go / (tall ? steep : 1)
        streak(g, words, x, go * (tall ? 1 : steep) - 40, steep, (tall ? 150 : 330) * (0.5 + near), 1.1 + 2.5 * near, Math.sin(k * Math.PI) * 0.9)
      }
    })
    // One comes in every few seconds, and goes back as the ball.
    const [px, long] = tall ? [w * 0.5, w * 0.24] : [Math.max(34, w * 0.03), clamp(h * 0.2, 90, 180)]
    const turn = Math.floor(t / ROUND)
    const k = t / ROUND - turn
    const meet = (n: number): Point => (tall ? [w * (0.16 + 0.42 * chance(n)), h - 64] : [px, h * (0.44 + 0.3 * chance(n))])
    const [[mx, my], [nx, ny]] = [meet(turn), meet(turn + 1)]
    if (k < HIT) {
      const q = (1 - k / HIT) * (tall ? h * 1.1 : w * 0.8)
      shine(g, () => streak(g, words, mx + q / (tall ? steep : 1), my - q * (tall ? 1 : steep), steep, tall ? 260 : 460, tall ? 5 : 8, 1, HEAT))
    } else {
      const back = (q: number): Point => (tall ? [mx + q * w * 0.5, my - q * h * 1.05] : [mx + q * w * 1.05, my - q * h * (0.5 + 0.35 * chance(turn + 9)) + Math.sin(q * Math.PI) * h * 0.05])
      const q = (k - HIT) / (1 - HIT)
      const there = beside(words, ...back(q))
      trail(g, along(29, (i) => back(Math.max(0, q - (1 - i) * 0.174))), long * 0.13 * there, HEAT, there)
      // The reward: it throws sparks.
      for (let i = 0; i < 70; i++) {
        const old = chance(i) * 0.3
        if (q < old) continue
        const [x, y] = back(q - old)
        const off = (chance(i + 31) - 0.5) * long * 1.5 * (old / 0.3)
        glow(g, x + off, y + Math.abs(off) * 0.4 + old * 60, long * 0.05, '#ffd98a', (1 - old / 0.3) * (0.6 + 0.4 * Math.sin(t * 20 + i)) * beside(words, x + off, y))
      }
      if (there) ball(g, ...back(q), long * 0.068 * there, HEAT)
    }
    const move = ease((k - HIT - 0.06) / (1 - HIT - 0.1))
    paddle(g, lerp(mx, nx, move) - (tall ? 0 : long * 0.1), lerp(my, ny, move) + (tall ? long * 0.1 : 0), long, tall, '#8fb8ff', k >= HIT ? Math.exp(-(k - HIT) * 12) : 0)
    for (const box of words) shade(g, box, '#1a1150', 0.4, tall ? 60 : 150)
  },
}

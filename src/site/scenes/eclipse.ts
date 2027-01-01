import { MOON, moonAt, SUN, TICK } from '../../core/sim'
import { apart, ball, bow, chance, clamp, dot, fill, glow, land, lerp, line, oval, shape, shine, spread, stars, TAU, type Field, type G, type Point, type Scene, type View } from './pen'
import { Rally } from './rally'

/* Eclipse: the sun stands in the middle of the court, with the words on it. The moon slides over it and off again, and the ball vanishes behind the moon. */

const DARK = '#090201'
const NEAR = '#0a0201'
const FLAME = '#ff9a35'
const rally = new Rally(1.7, 4, 0.8, 0.7)
const STILL = 3.65

/** The words have room on the sun, also where a phone cuts off its sides. */
const sunOf = ({ w, h, tall, box }: View) => {
  const words = box('.bill')
  return { x: w / 2, y: words.y + words.h / 2, r: tall ? Math.max(w * 0.6, words.h * 0.57) : Math.min(Math.hypot(words.w * 0.4, words.h / 2) + 8, h * 0.5) }
}
const circle = (g: G, x: number, y: number, r: number) => {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
}
function branch(g: G, x: number, y: number, angle: number, long: number, thick: number, seed: number) {
  const [x1, y1] = [x + Math.cos(angle) * long, y + Math.sin(angle) * long]
  bow(g, [x, y], [lerp(x, x1, 0.5) + (chance(seed) - 0.5) * long * 0.3, lerp(y, y1, 0.5)], [x1, y1], NEAR, thick)
  if (thick < 1) return
  for (let i = 0; i < 3; i++) branch(g, lerp(x, x1, 0.62 + i * 0.19), lerp(y, y1, 0.62 + i * 0.19), angle + (i - 1) * 0.62 + (chance(seed + i * 7) - 0.5) * 0.7, long * (0.5 + 0.22 * chance(seed + i)), thick * 0.56, seed * 3 + i + 1)
}
const EYE: Point[] = [[0.16, -0.1], [0.56, -0.1], [0.4, -0.42]]
const MOUTH: Point[] = [[-0.66, 0.12], [-0.42, 0.26], [-0.3, 0.16], [-0.1, 0.32], [0.1, 0.2], [0.28, 0.3], [0.42, 0.18], [0.66, 0.12], [0.46, 0.46], [0.2, 0.56], [0.08, 0.46], [-0.1, 0.58], [-0.42, 0.48]]
function pumpkin(g: G, x: number, y: number, r: number, t: number) {
  const lit = 0.86 + 0.14 * Math.sin(t * 7 + x) * Math.sin(t * 3.1 + x)
  g.fillStyle = '#1c0802'
  g.fillRect(x - r * 0.09, y - r * 1.02, r * 0.2, r * 0.36)
  for (const [at, wide] of [[-0.62, 0.42], [0.62, 0.42], [-0.32, 0.5], [0.32, 0.5], [0, 0.46]]) {
    const side = x + at * r
    oval(g, side, y, wide * r, r * 0.76, 0, spread(g, side, y - r * 0.25, 0, side, y, r * 0.95, [[0, '#c04a0c'], [1, '#4a1504']]))
  }
  shine(g, () => glow(g, x, y, r * 1.7, '#ff8a1f', 0.55 * lit))
  for (const hole of [EYE, EYE.map(([dx, dy]): Point => [-dx, dy]), MOUTH]) shape(g, hole.map(([dx, dy]) => [x + dx * r, y + dy * r]), `rgba(255, 214, 110, ${lit})`)
}
function bat(g: G, x: number, y: number, s: number, flap: number) {
  const tip = -flap * s * 0.5
  g.beginPath()
  g.ellipse(x, y, s * 0.11, s * 0.2, 0, 0, TAU)
  for (const side of [-s, s]) {
    g.moveTo(x + side * 0.04, y - s * 0.32)
    g.lineTo(x + side * 0.12, y - s * 0.12)
    g.quadraticCurveTo(x + side * 0.42, y - s * 0.3 + tip * 0.8, x + side, y + tip)
    g.quadraticCurveTo(x + side * 0.8, y + tip * 0.5 + s * 0.02, x + side * 0.72, y + s * 0.2 + tip * 0.4)
    g.quadraticCurveTo(x + side * 0.52, y + s * 0.02, x + side * 0.4, y + s * 0.24)
    g.quadraticCurveTo(x + side * 0.24, y + s * 0.06, x, y + s * 0.2)
    g.lineTo(x, y - s * 0.2)
  }
  g.fillStyle = DARK
  g.fill()
}

export const eclipse: Scene = {
  still: STILL,
  back(g, v) {
    const { w, h, tall } = v
    const { x, y, r } = sunOf(v)
    fill(g, v, [[0, '#160301'], [0.45, '#4a1205'], [0.8, '#8a2c0a'], [1, '#3a0d03']])
    stars(g, v, tall ? 60 : 160, '#ffd9a0')
    circle(g, x, y, r)
    g.rect(0, 0, w, h)
    g.fillStyle = spread(g, x, y, r * 0.94, x, y, r * 1.9, [[0, '#fff0c4'], [0.03, '#ffc05a'], [0.12, 'rgba(255,128,34,.85)'], [0.35, 'rgba(222,70,14,.5)'], [1, 'rgba(150,30,5,0)']])
    g.fill('evenodd')
    // The sky shows through the sun.
    dot(g, x, y, r, spread(g, x, y, 0, x, y, r, [[0, 'rgba(50,12,3,.5)'], [0.84, 'rgba(84,24,6,.5)'], [1, 'rgba(255,150,50,.7)']]))
    const size = tall ? w * 0.34 : Math.min(h * 0.36, w * 0.19)
    land(g, v, '#2a0803', (k) => h - size * (0.3 + 0.12 * Math.sin(k * 9 + 1) + 0.05 * Math.sin(k * 23)))
    land(g, v, NEAR, (k) => h - size * (0.2 + 0.3 * Math.abs(k - 0.5) ** 1.5 + 0.03 * Math.sin(k * 17)))
    g.lineCap = 'round'
    if (tall) return
    branch(g, w * 0.105, h - size * 0.2, -Math.PI / 2 + 0.1, size * 0.62, size * 0.1, 2)
    branch(g, w * 0.9, h - size * 0.2, -Math.PI / 2 - 0.12, size * 0.62, size * 0.1, 5)
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const { x, y, r } = sunOf(v)
    // It slides along a slant. Where it leaves a bit of the sun, that is the brightest.
    const slant = tall ? -1.15 : -0.72
    const [sx, sy] = [Math.cos(slant) * r, Math.sin(slant) * r]
    // The rhythm of the game, from the moment at which the moon has just covered all of it.
    const off = moonAt((t - STILL) / TICK) / SUN
    const size = MOON / SUN
    const bit = Math.abs(off) - size + 1
    const cover = 1 - clamp(bit / 2)
    const [mx, my] = [x + sx * off, y + sy * off]
    const field: Field = tall ? { x0: w * 0.12, x1: w * 0.88, y0: 78, y1: h - 84, up: true } : { x0: w * 0.055, x1: w * 0.955, y0: h * 0.2, y1: h * 0.72, up: false }
    const long = tall ? w * 0.24 : clamp(h * 0.2, 90, 190)
    g.lineCap = 'round'
    // Streamers of fire around the sun, the longest while the moon covers it.
    shine(g, () => {
      g.globalAlpha = 0.2
      for (let i = 0; i < 260; i++) {
        const a = (i / 260) * TAU + 0.03 * Math.sin(t * 0.6 + i * 2.3)
        const far = r * (0.12 + 0.34 * chance(i) ** 3 * (1 + 0.45 * Math.sin(t * 1.1 + i * 1.7)) + 0.05 * Math.sin(a * 5 + t * 0.4)) * (0.5 + 0.5 * cover)
        const b = a + 0.05 * Math.sin(a * 3 + t * 0.3)
        for (const [k, wide] of [[1, 2], [0.6, 5]]) line(g, [[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(b) * (r + far * k), y + Math.sin(b) * (r + far * k)]], i % 3 ? '#ff7a1c' : '#ffc76a', wide * (r / 330))
      }
      g.globalAlpha = 1
    })
    const color = '#ffb65c'
    rally.trail(g, field, t, 0.55, long * 0.13, color, 0.9)
    const [bx, by] = rally.ball(field, t)
    // The moon hides whatever is behind it.
    if (Math.hypot(bx - x, by - y) > r || Math.hypot(bx - mx, by - my) > r * size) ball(g, bx, by, long * 0.062, color)
    g.strokeStyle = '#ffe2ac'
    g.lineWidth = Math.max(2, r * 0.008)
    apart(g, () => {
      circle(g, x, y, r)
      g.clip()
      dot(g, mx, my, r * size, DARK)
      g.stroke()
    })
    circle(g, x, y, r)
    g.stroke()
    // The last bit of the sun, or the first.
    const bright = clamp(1 + bit / 0.07) * (1 - 0.8 * clamp((bit - 0.1) / 0.5))
    shine(g, () => {
      const [ax, ay] = [x - sx * Math.sign(off), y - sy * Math.sign(off)]
      glow(g, ax, ay, r * 0.42, '#ffd98f', 0.95 * bright)
      glow(g, ax, ay, r * 0.12, '#ffffff', bright)
      // The reward: this player’s paddle burns.
      const [px, py] = rally.paddle(field, 0, t)
      g.globalAlpha = 0.24
      for (let i = 0; i <= 46; i++) {
        const s = (i / 46) * 2 - 1
        const tongue = long * (0.24 + 0.13 * Math.sin(i * 2.4 + t * 6) + 0.09 * Math.sin(i * 5.1 - t * 9))
        for (const [k, thick, tint] of [[1, 0.035, '#ff5a12'], [0.65, 0.05, FLAME], [0.35, 0.05, '#ffe0a0']] as const) {
          // How far along the paddle and out from it each end is.
          const ends = [[s * long * 0.48, 0], [lerp(s * long * 0.48, s * (long * 0.5 + tongue * 0.55), k), tongue * k]]
          line(g, ends.map(([side, out]) => (tall ? [px + side, py + out] : [px - out, py + side])), tint, long * thick)
        }
      }
      g.globalAlpha = 1
    })
    rally.paddles(g, field, t, long, [FLAME, '#ff6a4a'], 5)
    for (let i = 0; i < (tall ? 6 : 11); i++) {
      const k = (chance(i) + t * (0.018 + 0.014 * chance(i + 40))) % 1.2 - 0.1
      const s = (tall ? 13 : 20) * (0.7 + 1.3 * chance(i + 9))
      const high = h * (tall ? (i % 2 ? 0.075 : 0.83) + 0.05 * chance(i + 3) : 0.07 + 0.5 * chance(i + 3))
      const at = (i % 2 ? k : 1 - k) * w
      // None of them flies in front of the words.
      if (Math.hypot(at - x, high - y) < r * 0.97 + s || (!tall && (at < w * 0.1 || at > w * 0.93))) continue
      bat(g, at, high + Math.sin(t * 1.4 + i) * 12, s, Math.sin(t * 9 + i * 2))
    }
    if (tall) for (const [at, big] of [[0.11, 27], [0.27, 19]]) pumpkin(g, w * at, h - big * 0.72, big, t)
    else for (const [at, big] of [[0.055, 0.056], [0.118, 0.038], [0.855, 0.06], [0.79, 0.04]]) pumpkin(g, w * at, h - h * big * 0.78 - 6, h * big, t)
  },
}

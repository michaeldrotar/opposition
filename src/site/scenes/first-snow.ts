import { randoms } from '../../core/sim'
import { chance, clamp, ease, fill, glow, lerp, paddle, place, stars, TAU, type Field, type G, type Scene, type View } from '../scenes'

/* First snow: deep snow lies on the night sky. A ball rolls through it, and uncovers the stars. It gathers the snow and gets bigger and slower, until a boost knocks it off. */

/** The rally that is played over and over: how far across each shot gets, past 1 and −1 off the wall, and how much it bends. The two with a boost come out of a snowball. */
const SHOTS = [
  { to: -0.62, bend: 0.12, boost: true },
  { to: 0.3, bend: -0.1 },
  { to: 1.5, bend: 0 },
  { to: -0.55, bend: 0.12 },
  { to: 0.1, bend: 0.3 },
  { to: 0.7, bend: -0.12, boost: true },
  { to: -0.2, bend: 0.1 },
  { to: -1.45, bend: 0 },
  { to: 0.62, bend: -0.1 },
  { to: 0.05, bend: -0.3 },
]
/** Seconds that a ball without snow takes across the court, and the same after a boost. */
const CROSS = 1.35
const FAST = 0.8
/** How much of what is missing to the biggest snowball every crossing adds, and how much of its speed that one loses. */
const GROWTH = 0.36
const HEAVY = 0.45
/** Seconds until snow begins to fill a track again, and until it is gone. */
const OPEN = 1.4
const GONE = 7.5

const fold = (v: number) => (v > 1 ? 2 - v : v < -1 ? -2 - v : v)
let snow = 0
let at = 0
const LEGS = SHOTS.map((shot, i) => {
  if (shot.boost) snow = 0
  const [from, r0] = [fold(SHOTS.at(i - 1)!.to), snow]
  snow += (1 - snow) * GROWTH
  const secs = shot.boost ? FAST : CROSS / (1 - HEAVY * ((r0 + snow) / 2))
  const leg = { ...shot, side: (i % 2) as 0 | 1, from, r0, r1: snow, t: at, secs }
  at += secs
  return leg
})
const ROUND = at
/** The size of what a boost knocks off. */
const FULL = snow

/** `n` counts the shots since the picture began. `r` is how much snow is on the ball, from 0 to 1. */
function ballAt(t: number) {
  const round = Math.floor(t / ROUND)
  const left = t - round * ROUND
  const i = LEGS.findLastIndex((leg) => leg.t <= left)
  const leg = LEGS[i]
  const k = clamp((left - leg.t) / leg.secs)
  return { leg, n: round * LEGS.length + i, k, ago: left - leg.t, u: leg.side ? 1 - k : k, v: fold(lerp(leg.from, leg.to, k) + leg.bend * Math.sin(k * Math.PI)), r: lerp(leg.r0, leg.r1, k) }
}
/** Where a paddle is. For a boost it waits to one side until the last moment. `dash`: how far into that it is, from 0 to 1. */
function paddleAt(side: 0 | 1, t: number) {
  const { leg, n, ago } = ballAt(t)
  // The hit before, and the one that it is on its way to.
  const mine = leg.side === side
  const last = LEGS[(((mine ? n : n - 1) % LEGS.length) + LEGS.length) % LEGS.length]
  const next = LEGS[(((mine ? n + 2 : n + 1) % LEGS.length) + LEGS.length) % LEGS.length]
  const gone = mine ? ago : ago + last.secs
  const all = last.secs + LEGS[(LEGS.indexOf(last) + 1) % LEGS.length].secs
  if (!next.boost) return { v: lerp(last.from, next.from, ease(clamp((gone / all - 0.1) / 0.7))), dash: 0, gone, lit: last }
  const wait = next.from + (next.from > 0 ? -0.95 : 0.95)
  const dash = clamp((gone - all + 0.2) / 0.2)
  return { v: dash ? lerp(wait, next.from, dash) : lerp(last.from, wait, ease(clamp((gone / all - 0.08) / 0.6))), dash, gone, lit: last }
}

interface Court { field: Field; small: number; big: number; long: number; slot: number }
function courtOf(v: View): Court {
  const { x, y, w, h } = v.box('.field')
  const big = v.tall ? Math.min(h * 0.13, w * 0.12) : clamp(h * 0.145, 16, 74)
  const slot = v.tall ? 22 : 44
  return { field: { x0: x + slot / 2, x1: x + w - slot / 2, y0: y + big, y1: y + h - big, up: false }, small: v.tall ? 5 : 9, big, long: v.tall ? Math.min(h * 0.27, w * 0.32) : h * 0.25, slot }
}

/** The night under the snow, as large as the picture, and what is cut out of the snow and the edge of that, both only as high as the court. */
const sheet = () => document.createElement('canvas')
const [night, cut, edge] = [sheet(), sheet(), sheet()]
function clean(c: HTMLCanvasElement, w: number, h: number) {
  if (c.width !== Math.round(w) || c.height !== Math.round(h)) Object.assign(c, { width: Math.round(w), height: Math.round(h) })
  const g = c.getContext('2d')!
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.clearRect(0, 0, c.width, c.height)
  return g
}

const BULBS = ['#ff4b4b', '#ffc04a', '#5aa8ff', '#ff86c0']
/** Lights on a string that somebody has left lying in the snow, between the court and the words. They and their glow, as wide as `r`, stay in the strip that the page has for them. */
function string({ w, box, tall }: View) {
  const { y, h } = box('.lights')
  const size = clamp(h / 140, 0.62, 1)
  const line = (k: number) => y + h * (0.2 + 0.08 * Math.sin(k * 9 + 0.7) + 0.04 * Math.sin(k * 23))
  const n = h ? (tall ? 9 : Math.round(w / 84)) : 0
  const bulbs = Array.from({ length: n }, (_, i) => {
    const k = (i + 0.5) / n
    const turn = (chance(i + 5) - 0.5) * 1.6 + (i % 2 ? Math.PI : 0)
    const lit = { x: k * w - Math.sin(turn) * 17 * size, y: line(k) + Math.cos(turn) * 17 * size }
    return { x: k * w, y: line(k), turn, lit, r: Math.min(84 * size, y + h - 6 - lit.y), color: BULBS[i % BULBS.length] }
  })
  return { line, size, bulbs }
}

/** How far it is from there to the nearest words. */
const WORDS = ['h1', '.game p', '.game a', '.hail', 'h2', '.twist', '.win', '.play', '.until', '.also']
const free = ({ box }: View, x: number, y: number) => Math.min(...WORDS.map((of) => { const b = box(of); return b.h ? Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)) : Infinity }))

/** A branch of a fir that lies in the snow, with snow on it. */
function fir(g: G, x: number, y: number, long: number, turn: number, seed: number) {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.lineCap = 'round'
  const dice = randoms(seed)
  const twig = (long: number, deep: number) => {
    g.strokeStyle = '#4b3127'
    g.lineWidth = long * 0.022
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(long * 0.5, -long * 0.04, long, 0)
    g.stroke()
    if (deep) for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
      const k = 0.16 + i * 0.13
      g.save()
      g.translate(long * k, -long * 0.03)
      g.rotate(side * (0.75 + 0.15 * dice()))
      twig(long * (0.5 - k * 0.36), 0)
      g.restore()
    }
    const n = Math.round(long / 2.6)
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const k = 0.06 + 0.94 * (i / n)
      const reach = Math.min(17, long * 0.13) * (1 - k * 0.45) * (0.8 + 0.4 * dice())
      g.strokeStyle = ['#0f3b3c', '#175052', '#0b2c33'][Math.floor(dice() * 3)]
      g.lineWidth = 1.7
      g.beginPath()
      g.moveTo(long * k, -long * 0.02)
      g.lineTo(long * k + reach * 0.75, -long * 0.02 + side * reach)
      g.stroke()
    }
    for (let i = 0; i < long / 12; i++) {
      const k = dice()
      g.fillStyle = '#f7fbff'
      g.beginPath()
      g.ellipse(long * k, (dice() - 0.5) * long * 0.05, 5 + 6 * dice(), 2.5 + 2.5 * dice(), dice() - 0.5, 0, TAU)
      g.fill()
    }
  }
  g.shadowColor = 'rgba(40, 72, 134, .5)'
  g.shadowBlur = 8
  g.shadowOffsetY = 6
  twig(long, 1)
  g.shadowColor = 'transparent'
  for (let i = 0; i < 7; i++) {
    const [bx, by, r] = [long * (0.06 + 0.1 * dice() * i * 0.5), (dice() - 0.5) * long * 0.12, long * 0.02 + 1.5]
    const skin = g.createRadialGradient(bx - r * 0.4, by - r * 0.4, 0, bx, by, r)
    skin.addColorStop(0, '#ff7a72')
    skin.addColorStop(0.4, '#d4162f')
    skin.addColorStop(1, '#7c0a20')
    g.fillStyle = skin
    g.beginPath()
    g.arc(bx, by, r, 0, TAU)
    g.fill()
  }
  g.restore()
}

/** Places all over a ball. */
const LUMPS = Array.from({ length: 40 }, (_, i) => {
  const z = 1 - (2 * i + 1) / 40
  return { x: Math.cos(i * 2.4) * Math.sqrt(1 - z * z), y: Math.sin(i * 2.4) * Math.sqrt(1 - z * z), z, big: 0.12 + 0.13 * ((i * 0.618034) % 1), dent: i % 2 === 0 }
})
/** It rolls to one side, as far around as `turn`. */
function snowball(g: G, x: number, y: number, r: number, way: number, turn: number) {
  g.fillStyle = 'rgba(6, 14, 46, .4)'
  g.beginPath()
  g.ellipse(x + r * 0.32, y + r * 0.4, r * 1.04, r * 0.98, 0, 0, TAU)
  g.fill()
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const seen = LUMPS.map((p) => ({ ...p, u: way * (p.x * c + p.z * s), z: p.z * c - p.x * s }))
  const skin = g.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.1, x - r * 0.1, y - r * 0.1, r * 1.12)
  for (const [k, color] of [[0, '#ffffff'], [0.42, '#eaf3ff'], [0.75, '#b4cdf0'], [1, '#7299d3']] as const) skin.addColorStop(k, color)
  g.fillStyle = skin
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  for (const p of seen) if (Math.abs(p.z) < 0.4) { g.moveTo(x + p.u * r, y + p.y * r); g.arc(x + p.u * r * 0.92, y + p.y * r * 0.92, r * p.big * 0.8, 0, TAU) }
  g.fill()
  for (const p of seen) {
    if (p.z < 0.08) continue
    const [px, py, size] = [x + p.u * r, y + p.y * r, r * p.big * (0.45 + 0.55 * p.z)]
    const a = clamp(p.z * 2.4)
    for (const [d, color] of [[0.2, p.dent ? '255, 255, 255' : '96, 134, 196'], [-0.12, p.dent ? '92, 130, 194' : '255, 255, 255']] as const) {
      g.fillStyle = `rgba(${color}, ${(p.dent ? 0.34 : 0.42) * a})`
      g.beginPath()
      g.ellipse(px + size * d, py + size * d, size * (0.5 + 0.5 * p.z), size, 0, 0, TAU)
      g.fill()
    }
  }
}

export const firstSnow: Scene = {
  still: 9.3,
  top: '20, 38, 84',
  back(g, v) {
    const { w, h, tall, box } = v
    const sharp = g.getTransform().a
    const sky = clean(night, w * sharp, h * sharp)
    sky.setTransform(sharp, 0, 0, sharp, 0, 0)
    fill(sky, v, [[0, '#0a1238'], [0.5, '#141a4c'], [1, '#0b1034']])
    sky.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 9; i++) glow(sky, chance(i + 2) * w, box('.field').y + chance(i + 30) * box('.field').h, w * (0.1 + 0.12 * chance(i + 11)), i % 3 ? '#4a3fc0' : '#b0468e', 0.42)
    sky.globalCompositeOperation = 'source-over'
    stars(sky, v, tall ? 520 : 1900, '#ffffff', 9)
    stars(sky, v, tall ? 60 : 260, '#ffe2a8', 23)

    fill(g, v, [[0, '#cfe0f6'], [0.45, '#e9f2fd'], [1, '#c3d7f1']])
    // Soft hills and hollows.
    for (let i = 0; i < (tall ? 16 : 34); i++) {
      const [x, y, r] = [chance(i + 80) * w, chance(i + 120) * h, (tall ? 90 : 190) * (0.5 + chance(i + 160))]
      glow(g, x + r * 0.3, y + r * 0.34, r, '#7ea2dc', 0.34)
      glow(g, x, y, r, '#ffffff', 0.8)
    }
    const dice = randoms(77)
    for (let i = 0; i < w * h * 0.004; i++) {
      const [x, y] = [dice() * w, dice() * h]
      g.fillStyle = dice() < 0.5 ? 'rgba(255, 255, 255, .85)' : 'rgba(104, 142, 204, .35)'
      g.fillRect(x, y, 1.3, 1.3)
    }
    // A hare has been here.
    const wide = !tall && h > 500
    const steps = wide ? 17 : 0
    for (let i = 0; i < steps; i++) {
      const k = i / steps
      const [x, y] = [w * (0.88 - 0.5 * k), h - 34 - 13 * Math.sin(k * 5)]
      if (free(v, x - 8, y) < 34) continue
      for (const [dx, dy, long, thick] of [[0, -7, 9, 4], [0, 7, 9, 4], [-17, -2.5, 4.5, 3.4], [-24, 3, 4.5, 3.4]]) {
        for (const [d, color] of [[1.6, '#ffffff'], [0, '#86a6d8']] as const) {
          g.fillStyle = color
          g.beginPath()
          g.ellipse(x + dx + d, y + dy + d, long, thick, 0.08, 0, TAU)
          g.fill()
        }
      }
    }
    // As large as the words leave room for.
    let size = clamp(w / 1440, 0.7, 1.15)
    const near = (size: number) => [0, 0.25, 0.5, 0.75, 1].some((k) => free(v, w + 34 - 215 * size * k, h - 8 - 88 * size) < 10 || free(v, w + 34 - 215 * size, h - 8 - 88 * size * k) < 10)
    while (size > 0.4 && near(size)) size -= 0.05
    if (wide && !near(size)) {
      fir(g, w + 34, h - 8, 210 * size, Math.PI + 0.06, 4)
      fir(g, w + 30, h - 6, 96 * size, Math.PI + 0.7, 9)
    }
    // The string lies half in the snow.
    const { line, size: scale, bulbs } = string(v)
    if (bulbs.length) for (const [d, color, thick] of [[3, 'rgba(84, 120, 186, .5)', 5], [0, '#1c4a4c', tall ? 1.6 : 2.6]] as const) {
      g.strokeStyle = color
      g.lineWidth = thick
      g.beginPath()
      for (let i = 0; i <= 240; i++) g.lineTo((i / 240) * w, line(i / 240) + d)
      g.stroke()
    }
    for (const { x, y, turn, color } of bulbs) {
      g.save()
      g.translate(x, y)
      g.rotate(turn)
      g.scale(scale, scale)
      g.fillStyle = '#123638'
      g.fillRect(-4, 0, 8, 8)
      g.fillStyle = color
      g.beginPath()
      g.moveTo(-5, 8)
      g.bezierCurveTo(-11, 18, -4, 27, 0, 30)
      g.bezierCurveTo(4, 27, 11, 18, 5, 8)
      g.fill()
      g.fillStyle = 'rgba(255, 255, 255, .6)'
      g.beginPath()
      g.ellipse(-3, 15, 1.7, 4.4, 0.2, 0, TAU)
      g.fill()
      g.restore()
    }
  },
  front(g, v, t) {
    const { w, h, tall } = v
    const court = courtOf(v)
    const { field, small, big, slot } = court
    const sharp = g.getTransform().a
    const size = (r: number) => lerp(small, big, r)
    /** The ball touches the paddles with its edge. */
    const spot = (u: number, across: number, r: number) => { const gap = court.long * 0.065 + size(r); return place({ ...field, x0: field.x0 + gap, x1: field.x1 - gap }, u, across) }

    // What the ball has cleared, one piece after the other. A piece keeps its shape for as long as it can be seen.
    const step = 1 / 30
    const now = ballAt(t)
    const track: { x: number; y: number; r: number; age: number; n: number }[] = []
    for (let n = Math.floor(t / step), first = true; n * step > t - GONE; n--, first = false) {
      const time = first ? t : n * step
      const b = first ? now : ballAt(time)
      const [x, y] = spot(b.u, b.v, b.r)
      const age = t - time
      const shut = ease(clamp((age - OPEN) / (GONE - OPEN)))
      track.push({ x, y, r: (size(b.r) + (tall ? 3 : 7)) * (1 - shut), age, n })
    }
    // The snow is pushed up a little beyond the court.
    const over = big * 1.5 + 24
    const top = Math.floor((field.y0 - over) * sharp)
    const high = Math.ceil((field.y1 + over) * sharp) - top
    const pixel = h / night.height
    const c = clean(cut, w * sharp, high)
    c.setTransform(sharp, 0, 0, sharp, 0, -top)
    c.lineCap = 'round'
    c.fillStyle = c.strokeStyle = '#fff'
    c.beginPath()
    for (const side of [field.x0, field.x1]) c.roundRect(side - slot / 2, field.y0 - big, slot, field.y1 - field.y0 + 2 * big, slot / 2)
    c.fill()
    for (let i = 1; i < track.length; i++) {
      const [a, b] = [track[i - 1], track[i]]
      // After a boost, the small one after a big one begins closer to the paddle.
      const r = Math.min(a.r, b.r)
      if (r < 1) continue
      c.lineWidth = r * 2
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(b.x, b.y)
      c.stroke()
      // The edges have crumbled.
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1
      c.beginPath()
      for (let j = 0; j < Math.max(2, long / 14); j++) {
        const k = chance(b.n * 3 + j * 17)
        const side = j % 2 ? 1 : -1
        const [x, y] = [lerp(a.x, b.x, k) - ((b.y - a.y) / long) * r * side * 0.94, lerp(a.y, b.y, k) + ((b.x - a.x) / long) * r * side * 0.94]
        const lump = r * (0.07 + 0.17 * chance(b.n + j * 5))
        c.moveTo(x + lump, y)
        c.arc(x, y, lump, 0, TAU)
      }
      c.fill()
    }
    // A bright edge where it is pushed up, and the shadow of that.
    const put = (picture: HTMLCanvasElement, x = 0, y = 0) => g.drawImage(picture, x, y + top * pixel, w, high * pixel)
    const e = clean(edge, w * sharp, high)
    const tint = (color: string) => { e.globalCompositeOperation = 'source-over'; e.clearRect(0, 0, edge.width, edge.height); e.drawImage(cut, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = color; e.fillRect(0, 0, edge.width, edge.height) }
    const rim = tall ? 1.6 : 3.4
    g.globalCompositeOperation = 'source-over'
    tint('#86a9de')
    g.globalAlpha = 0.5
    put(edge, rim * 1.9, rim * 2.2)
    g.globalAlpha = 1
    tint('#ffffff')
    for (const [dx, dy] of [[-1, -1], [1, 1], [1.1, -0.6], [-0.6, 1.1]]) put(edge, dx * rim, dy * rim)
    // The sky, and on it the shadow of the snow around it.
    c.setTransform(1, 0, 0, 1, 0, 0)
    e.globalCompositeOperation = 'source-over'
    e.fillStyle = '#5c7fc4'
    e.fillRect(0, 0, edge.width, edge.height)
    e.globalCompositeOperation = 'destination-out'
    e.drawImage(cut, (tall ? 2 : 5) * sharp, (tall ? 2.4 : 6) * sharp)
    c.globalCompositeOperation = 'source-in'
    c.drawImage(night, 0, -top)
    c.globalCompositeOperation = 'source-atop'
    c.drawImage(edge, 0, 0)
    put(cut)
    // Snow falls into it again.
    g.fillStyle = '#eef5ff'
    g.beginPath()
    for (const p of track) for (let j = 0; j < 3; j++) {
      const lies = clamp((p.age - 0.8) / (GONE - 2.5)) - chance(p.n * 7.3 + j * 1.9) * 0.9
      if (lies < 0) continue
      const [a, far] = [chance(p.n * 1.7 + j * 31) * TAU, Math.sqrt(chance(p.n * 5.3 + j * 3)) * p.r]
      const r = Math.min(1, lies * 5) * (tall ? 0.9 : 1.7) * (0.7 + chance(p.n + j))
      g.moveTo(p.x + Math.cos(a) * far + r, p.y + Math.sin(a) * far)
      g.arc(p.x + Math.cos(a) * far, p.y + Math.sin(a) * far, r, 0, TAU)
    }
    g.fill()

    // The lights shine onto the snow, and take turns doing it.
    g.globalCompositeOperation = 'multiply'
    const { bulbs } = string(v)
    bulbs.forEach(({ lit, r, color }, i) => glow(g, lit.x, lit.y, r, color, 0.75 * (0.55 + 0.45 * Math.sin(t * 0.9 + i * 2.1))))
    g.globalCompositeOperation = 'lighter'
    bulbs.forEach(({ lit, r, color }, i) => glow(g, lit.x, lit.y, Math.min(20, r), color, 0.35 + 0.5 * Math.sin(t * 0.9 + i * 2.1)))
    g.globalCompositeOperation = 'source-over'

    for (const side of [0, 1] as const) {
      const p = paddleAt(side, t)
      const color = side ? '#ff5a4a' : '#4a9dff'
      const [x, y] = place(field, side, p.v)
      if (p.dash > 0) for (const back of [0.03, 0.06, 0.09]) {
        g.globalAlpha = 0.5 * p.dash
        paddle(g, ...place(field, side, paddleAt(side, t - back).v), court.long, false, '#ffa63d', 0)
      }
      g.globalAlpha = 1
      paddle(g, x, y, court.long, false, p.lit.boost ? '#ffa63d' : color, Math.exp(-p.gone * 4.5))
    }

    const [x, y] = spot(now.u, now.v, now.r)
    const r = size(now.r)
    const way = now.leg.side ? -1 : 1
    if (now.leg.boost) {
      // The snow flies off where it was hit.
      const [hx, hy] = place(field, now.leg.side, now.leg.from)
      const k = now.ago
      const puff = clamp(k / 0.75)
      if (puff < 1) for (let i = 0; i < 6; i++) glow(g, hx + way * big * (0.6 + 2.2 * Math.sqrt(puff) * chance(i)), hy + big * 2.6 * (chance(i + 9) - 0.5) * Math.sqrt(puff), big * (1.3 + 1.6 * puff), '#ffffff', 0.85 * (1 - puff) ** 1.5)
      // Behind it, the ball is a star again.
      const flown = Array.from({ length: 13 }, (_, i) => { const b = ballAt(Math.max(t - now.ago, t - (0.42 * (12 - i)) / 12)); return spot(b.u, b.v, b.r) })
      const tail = g.createLinearGradient(...flown[0], x, y)
      tail.addColorStop(0, 'rgba(255, 166, 61, 0)')
      tail.addColorStop(1, 'rgba(255, 190, 104, .95)')
      g.strokeStyle = tail
      g.lineCap = 'round'
      g.lineWidth = small * 1.5
      g.beginPath()
      for (const at of flown) g.lineTo(...at)
      g.stroke()
    }
    // What was knocked off lies there for a while.
    for (const back of [now.n, now.n - 1, now.n - 2]) {
      const leg = LEGS[((back % LEGS.length) + LEGS.length) % LEGS.length]
      if (!leg.boost) continue
      let ago = now.ago
      for (let i = back; i < now.n; i++) ago += LEGS[((i % LEGS.length) + LEGS.length) % LEGS.length].secs
      const [hx, hy] = place(field, leg.side, leg.from)
      const out = leg.side ? -1 : 1
      const a = clamp((3 - ago) / 1.2)
      const flown = 1 - Math.exp(-ago * 4.2)
      if (a) for (let i = 0; i < (tall ? 16 : 30); i++) {
        const angle = (chance(i + 70) - 0.5) * 2.7
        const s = big * (0.07 + 0.26 * chance(i + 44) ** 2) * a
        // It stays on the court, with its shadow and however high it flies.
        const down = Math.sin(angle)
        const room = Math.max(0, (down > 0 ? field.y1 + big * 0.5 - hy : hy - field.y0) - 2 * s) / Math.abs(down)
        const wide = (field.x1 - field.x0) / Math.max(0.01, Math.cos(angle))
        const far = Math.min(big * (1 + 7.5 * chance(i + 21) ** 1.4 * FULL), Math.min(room, wide) * (0.5 + 0.5 * chance(i + 60))) * flown
        const high = Math.max(0, Math.sin(clamp(ago / (0.35 + 0.4 * chance(i))) * Math.PI)) * big * 0.9
        const [cx, cy] = [hx + out * Math.cos(angle) * far, hy + down * far]
        g.fillStyle = `rgba(20, 40, 96, ${0.38 * a})`
        g.beginPath()
        g.arc(cx + s * 0.4 + high * 0.4, cy + s * 0.5 + high * 0.5, s, 0, TAU)
        g.fill()
        const skin = g.createRadialGradient(cx - s * 0.4, cy - high - s * 0.4, 0, cx, cy - high, s * 1.1)
        skin.addColorStop(0, '#ffffff')
        skin.addColorStop(0.5, '#e6f0ff')
        skin.addColorStop(1, '#86aae0')
        g.fillStyle = skin
        g.beginPath()
        g.arc(cx, cy - high, s, 0, TAU)
        g.fill()
      }
    }
    g.globalCompositeOperation = 'lighter'
    glow(g, x, y, r * 1.2 + small * 3.4, now.leg.boost ? '#ffb24d' : '#a9ccff', 0.85 * (1 - 0.6 * now.r))
    g.globalCompositeOperation = 'source-over'
    if (now.r > 0.04) snowball(g, x, y, r, way, ((field.x1 - field.x0) * now.k) / big / 1.5)
    g.globalAlpha = clamp(1 - now.r * 5)
    g.fillStyle = '#fff'
    g.beginPath()
    g.arc(x, y, small * 1.1, 0, TAU)
    g.fill()
    g.globalAlpha = 1
    // Powder that it throws up.
    for (let i = 0; i < (tall ? 14 : 34); i++) {
      const life = 0.35 + 0.35 * chance(i)
      const birth = Math.floor(t / life + chance(i + 5)) * life - chance(i + 5) * life
      const b = ballAt(birth)
      const k = (t - birth) / life
      const [px, py] = spot(b.u, b.v, b.r)
      const side = i % 2 ? 1 : -1
      const s = size(b.r)
      const q = 1 - (1 - k) ** 2
      g.fillStyle = `rgba(${i % 3 ? '255, 255, 255' : '150, 184, 236'}, ${1 - k})`
      g.beginPath()
      g.arc(px + (b.leg.side ? -1 : 1) * s * (0.6 - 0.9 * q * chance(i + 3)), py + side * s * (0.8 + 0.9 * q * chance(i + 8)) - s * 0.5 * Math.sin(k * Math.PI), (tall ? 0.9 : 1.6) * (0.7 + chance(i + 13)), 0, TAU)
      g.fill()
    }

    // It is still snowing.
    for (let i = 0; i < (tall ? 40 : 110); i++) {
      const near = chance(i + 50) ** 2
      const fy = ((chance(i) + t * (0.025 + 0.05 * near)) % 1) * (h + 20) - 10
      const fx = (((chance(i + 200) + 0.014 * Math.sin(t * (0.4 + near) + i)) % 1) + 1) % 1
      const s = (tall ? 0.8 : 1.1) + (tall ? 1.6 : 2.6) * near
      // None falls through the words.
      g.globalAlpha = clamp((free(v, fx * w, fy) - 6) / 26)
      g.fillStyle = `rgba(90, 128, 194, ${0.16 + 0.2 * near})`
      g.beginPath()
      g.arc(fx * w + s * 0.7, fy + s * 0.9, s, 0, TAU)
      g.fill()
      g.fillStyle = `rgba(255, 255, 255, ${0.6 + 0.4 * near})`
      g.beginPath()
      g.arc(fx * w, fy, s, 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
  },
}

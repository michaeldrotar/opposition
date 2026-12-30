import { venus } from '../../art-valentines'
import { chance, clamp, ease, fill, glow, lerp, place, shade, stars, TAU, type Field, type G, type Scene, type View } from '../scenes'

/* Double star: at dawn, over the rose that Venus draws around the Earth, two balls circle each other and braid their ribbons, until a boost parts them. */

type Point = [x: number, y: number]
const WINE = '#6d0d3c'
/** From the shadow to the light on each ribbon, and its ball. */
const SATIN = [[[142, 8, 52], [214, 26, 78], [255, 134, 156]], [[186, 96, 8], [242, 156, 30], [255, 226, 150]]]
/** `k` from 0 to 1 is how much light falls on it. */
const satin = (i: number, k: number) => {
  const [from, to, q] = k < 0.5 ? [SATIN[i][0], SATIN[i][1], k * 2] : [SATIN[i][1], SATIN[i][2], k * 2 - 1]
  return `rgb(${from.map((v, n) => Math.round(lerp(v, to[n], q))).join()})`
}

/* The match: `LOOP` seconds from one serve to the next. This player is at `u` 0, and the first hit is the other’s. */
const LOOP = 13.4
const BEAT = 1.5
const HITS = [0, 1, 2, 3, 4, 5].map((k) => 0.95 + k * BEAT)
const PART = HITS[5]
/** After the boost: the ball that it took along comes back twice, and gets past the other player at last. The one that it left behind already did. */
const [ANSWER, AGAIN, LAST, MISS] = [PART + 0.85, PART + 2.35, PART + 3.5, PART + 1.9]
const OUT = 1.12

/** One way from `t0` to `t1`. */
interface Leg { t0: number; t1: number; u0: number; u1: number; v0: number; v1: number; bend: number }
const along = (legs: Leg[], t: number): Point | null => {
  const leg = legs.find(({ t0, t1 }) => t0 <= t && t < t1)
  if (!leg) return null
  const k = (t - leg.t0) / (leg.t1 - leg.t0)
  return [lerp(leg.u0, leg.u1, k), lerp(leg.v0, leg.v1, k) + leg.bend * Math.sin(k * Math.PI)]
}
/** Where everything goes between two serves, which is a little different each time. `from`: where on the court the serve is. */
function plan(round: number, from: number) {
  const spot = (i: number) => (chance(round * 13 + i) * 2 - 1) * 0.62
  const bend = (i: number) => (chance(round * 7 + i + 40) - 0.5) * 0.7
  const spots = HITS.map((_, i) => spot(i))
  spots[5] *= 0.4
  const up = chance(round + 3) < 0.5 ? 1 : -1
  const [answer, again, miss, last] = [0.66 * up, 0.3 * up * chance(round + 5), -0.74 * up, -0.55 * up]
  const both: Leg[] = HITS.map((t1, i) => ({ t0: i ? HITS[i - 1] : 0, t1, u0: i ? i % 2 : from, u1: i % 2 ? 0 : 1, v0: i ? spots[i - 1] : 0, v1: spots[i], bend: bend(i) }))
  // On their own, each starts from where it met the paddle.
  const alone = (gap: number): Leg[][] => {
    const taken = [
      { t0: PART, t1: ANSWER, u0: 0, u1: 1, v0: spots[5] + gap, v1: answer, bend: -0.25 * up },
      { t0: ANSWER, t1: AGAIN, u0: 1, u1: 0, v0: answer, v1: again, bend: 0.2 },
      { t0: AGAIN, t1: LAST + 0.14, u0: 0, u1: OUT, v0: again, v1: last, bend: 0.15 * up },
    ]
    const left = [{ t0: PART, t1: MISS + 0.2, u0: 0, u1: OUT, v0: spots[5] - gap, v1: miss, bend: 0 }]
    return [taken, left]
  }
  const paddles: Point[][] = [
    [[-1, 0], [HITS[1], spots[1]], [HITS[3], spots[3]], [PART, spots[5]], [AGAIN, again], [LOOP, 0]],
    [[-1, 0], [HITS[0], spots[0]], [HITS[2], spots[2]], [HITS[4], spots[4]], [ANSWER, answer], [MISS, miss + 0.45 * up], [LAST, last + 0.42 * up], [LOOP, 0]],
  ]
  return { both, alone, paddles }
}
const turnAt = (t: number) => 0.6 + t * 6.6

/** The court, the size of what is on it, and where the serve is: in the middle of the rose. */
function layout({ w, h, tall, box }: View) {
  const at = box('.dance')
  const [x, y] = [at.x + at.w / 2, at.y + at.h / 2]
  const r = tall ? Math.min(at.h * 0.47, w * 0.4) : Math.min(at.h * 0.44, at.w * 0.44)
  const edge = tall ? 16 : 34
  const field: Field = { x0: edge, x1: w - edge, y0: tall ? at.y + 14 : h * 0.17, y1: tall ? at.y + at.h - 10 : h * 0.86, up: false }
  return { x, y, r, field, long: tall ? 66 : clamp(h * 0.17, 80, 150), far: tall ? 25 : clamp(h * 0.075, 38, 66), from: (x - field.x0) / (field.x1 - field.x0) }
}

/** Where both balls were at `t`, on the screen. `deep`: which of the two is in front. */
function balls(v: View, l: ReturnType<typeof layout>, t: number) {
  const round = Math.floor(t / LOOP)
  const s = t - round * LOOP
  const { both, alone } = plan(round, l.from)
  const turn = turnAt(s)
  const high = l.field.y1 - l.field.y0
  if (s < PART) {
    const [u, across] = along(both, s)!
    const [x, y] = place(l.field, u, across * 0.86)
    // They line up on their way to a paddle.
    const line = ease(clamp(Math.min(x - l.field.x0, l.field.x1 - x) / (l.far * 3)))
    return [0, 1].map((i) => { const a = turn + i * TAU / 2; return { at: [x + Math.cos(a) * l.far * line, y + Math.sin(a) * l.far] as Point, deep: Math.cos(a) } })
  }
  const gap = Math.sin(turnAt(PART)) * l.far / (high / 2) / 0.86
  return alone(gap).map((legs) => { const at = along(legs, s); return { at: at && place(l.field, at[0], at[1] * 0.86), deep: 0 } })
}

/** Both ribbons, the one in front over the other. Each narrows towards its end and shows more or less of its shiny side as it turns. */
function ribbons(g: G, v: View, l: ReturnType<typeof layout>, t: number) {
  const [n, secs, wide] = [v.tall ? 54 : 84, 1.55, l.long * (v.tall ? 0.17 : 0.19)]
  // It begins with the serve.
  const start = Math.floor(t / LOOP) * LOOP
  const past = Array.from({ length: n + 1 }, (_, i) => { const at = t - secs * (1 - i / n); return at < start ? null : balls(v, l, at) })
  const parts: { deep: number; from: Point; to: Point; half: [number, number]; light: number; i: number }[] = []
  for (const i of [0, 1]) for (let k = 1; k <= n; k++) {
    const [from, to] = [past[k - 1]?.[i], past[k]?.[i]]
    if (!from?.at || !to?.at) continue
    const twist = (k: number) => Math.cos((t - secs * (1 - k / n)) * 4.3 + i * 1.9)
    const half = (k: number) => (wide / 2) * Math.min(1, (k / n) * 1.5) * (0.5 + 0.5 * Math.abs(twist(k)))
    parts.push({ deep: to.deep, from: from.at, to: to.at, half: [half(k - 1), half(k)], light: 0.5 + 0.5 * twist(k), i })
  }
  const add = ({ from, to, half }: (typeof parts)[number], dy = 0) => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
    const d = Math.hypot(dx, dz) || 1
    // A little longer on both sides, so that no line shows between two parts.
    const [ex, ey] = [(dx / d) * 0.7, (dz / d) * 0.7]
    const [nx, ny] = [-dz / d, dx / d]
    g.moveTo(from[0] - ex + nx * half[0], from[1] - ey + ny * half[0] + dy)
    g.lineTo(to[0] + ex + nx * half[1], to[1] + ey + ny * half[1] + dy)
    g.lineTo(to[0] + ex - nx * half[1], to[1] + ey - ny * half[1] + dy)
    g.lineTo(from[0] - ex - nx * half[0], from[1] - ey - ny * half[0] + dy)
    g.closePath()
  }
  g.fillStyle = WINE
  g.globalAlpha = 0.13
  g.beginPath()
  for (const part of parts) add(part, l.long * 0.09)
  g.fill()
  g.globalAlpha = 1
  for (const part of parts.sort((a, b) => a.deep - b.deep)) {
    g.fillStyle = satin(part.i, part.light)
    g.beginPath()
    add(part)
    g.fill()
  }
}
function ball(g: G, [x, y]: Point, r: number, i: number) {
  glow(g, x, y, r * 4.2, i ? '#fff0c0' : '#ffe0e6', 0.95)
  const skin = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r)
  for (const [at, color] of [[0, '#ffffff'], [0.25, satin(i, 0.95)], [0.62, satin(i, 0.5)], [1, satin(i, 0)]] as const) skin.addColorStop(at, color)
  g.fillStyle = skin
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}
/** The reward: `k` from 0 to 1 is how far it has opened and faded. */
function rose(g: G, x: number, y: number, r: number, k: number, turn: number) {
  if (k <= 0 || k >= 1) return
  const a = Math.min(1, k * 8) * (1 - ease(clamp((k - 0.45) / 0.55)))
  for (const [n, out, size, late, edge, deep] of [[5, 0.46, 0.5, 0, '#f0476f', '#7d0a34'], [5, 0.29, 0.37, 0.04, '#ff6c8a', '#93103c'], [5, 0.16, 0.25, 0.08, '#ff93a6', '#a8184a'], [3, 0.06, 0.14, 0.12, '#ffc2c4', '#c02a58']] as const) {
    const open = r * (1 - (1 - clamp((k - late) / 0.35)) ** 3)
    for (let i = 0; i < n; i++) {
      const angle = turn + (i * TAU) / n + size * 9 - 0.5 * (1 - open / r)
      // Dark where a petal comes out from under the next ones, and light at its edge.
      const petal = g.createRadialGradient(x, y, open * out * 0.6, x, y, Math.max(1, open * (out + size)))
      petal.addColorStop(0, deep)
      petal.addColorStop(0.85, edge)
      petal.addColorStop(1, '#ffc4cc')
      g.globalAlpha = 0.92 * a
      g.fillStyle = petal
      g.beginPath()
      g.ellipse(x + Math.cos(angle) * out * open, y + Math.sin(angle) * out * open, size * open * 0.94, size * open * 1.12, angle, 0, TAU)
      g.fill()
    }
  }
  g.globalAlpha = 1
}
function paddle(g: G, x: number, y: number, long: number, color: string, lit: number) {
  const wide = long * 0.13
  glow(g, x, y, long * (0.75 + 0.3 * lit), '#fff4ea', 0.7 + 0.3 * lit)
  g.fillStyle = color
  g.beginPath()
  g.roundRect(x - wide / 2, y - long / 2, wide, long, wide / 2)
  g.fill()
  g.fillStyle = 'rgba(255, 255, 255, 0.45)'
  g.beginPath()
  g.roundRect(x - wide * 0.28, y - long * 0.42, wide * 0.2, long * 0.84, wide * 0.1)
  g.fill()
}
/** Clouds from edge to edge, seen from above. */
function clouds(g: G, { w, h }: View, base: number, size: number, color: string, seed: number) {
  g.fillStyle = color
  g.beginPath()
  g.rect(0, base, w, h - base)
  for (let i = 0; i * size * 0.7 < w + size; i++) {
    const r = size * (0.45 + 0.5 * chance(i + seed))
    const x = i * size * 0.7
    g.moveTo(x + r, base + size * 0.2)
    g.arc(x, base + size * 0.2, r, 0, TAU)
  }
  g.fill()
}

const above = document.createElement('canvas')
/** Everything that moves is drawn on its own first, so that it can give way to the words without a shadow on the sky. */
function layer(screen: G) {
  const { width, height } = screen.canvas
  if (above.width !== width || above.height !== height) Object.assign(above, { width, height })
  const g = above.getContext('2d')!
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, width, height)
  g.setTransform(screen.getTransform())
  return g
}

export const valentines: Scene = {
  still: 3.6,
  top: '66, 10, 52',
  back(g, v) {
    const { w, h, tall } = v
    const l = layout(v)
    // It gets light right below the line at the top, however low the screen is.
    const day = Math.min(0.4, 185 / h)
    fill(g, v, [[0, '#5a1147'], [day / 2, '#a12c63'], [day, '#ee7c90'], [day + 0.28, '#ffb0a3'], [0.8, '#ffdcc6'], [1, '#fff1e2']])
    stars(g, { ...v, h: h * 0.34 }, tall ? 40 : 110, '#fff4e4', 8)
    // The sun is about to rise behind the rose.
    g.globalCompositeOperation = 'lighter'
    glow(g, l.x, l.y, l.r * 1.9, '#ffd9a8', 0.55)
    g.globalCompositeOperation = 'source-over'
    const at = (k: number, r = l.r): Point => { const [x, y] = venus(k); return [l.x + x * r, l.y + y * r] }
    // Threads from the sun’s side to the other, as fine as the lines on a banknote.
    g.strokeStyle = '#c2185b'
    g.lineWidth = 0.6
    g.globalAlpha = 0.16
    g.beginPath()
    for (let i = 0; i < 400; i++) { g.moveTo(...at(i / 400)); g.lineTo(...at(i / 400 + 1 / 26)) }
    g.stroke()
    g.lineJoin = 'round'
    for (const [r, width, color, a] of [[1, 5, '#fff3e4', 0.75], [1, 1.8, '#c2185b', 0.85]] as const) {
      g.globalAlpha = a
      g.strokeStyle = color
      g.lineWidth = width * (tall ? 0.7 : 1)
      g.beginPath()
      for (let i = 0; i <= 900; i++) g.lineTo(...at(i / 900, l.r * r))
      g.stroke()
    }
    g.globalAlpha = 1
    const size = tall ? 54 : 110
    clouds(g, v, h - size * 0.62, size, 'rgba(255, 196, 178, 0.75)', 3)
    clouds(g, v, h - size * 0.28, size * 0.8, 'rgba(255, 240, 226, 0.95)', 30)
  },
  front(screen, v, t) {
    const l = layout(v)
    const g = layer(screen)
    const round = Math.floor(t / LOOP)
    const s = t - round * LOOP
    const { paddles } = plan(round, l.from)
    // Venus on her way.
    const k = t / 90
    for (let i = 0; i <= 40; i++) { const [x, y] = venus(k - (40 - i) * 0.0006); glow(g, l.x + x * l.r, l.y + y * l.r, l.r * 0.05, '#fff8e8', (i / 40) ** 2 * 0.5) }
    const [px, py] = venus(k)
    glow(g, l.x + px * l.r, l.y + py * l.r, l.r * 0.13, '#ffffff')

    const where = ([side, moves]: [number, Point[]]) => {
      const i = Math.max(1, moves.findIndex(([time]) => time > s))
      const [[t0, v0], [t1, v1]] = [moves[i - 1], moves[i]]
      return place(l.field, side, lerp(v0, v1, ease(clamp(((s - t0) / (t1 - t0) - 0.1) / 0.72))) * 0.86)
    }
    const [mine, theirs] = [where([0, paddles[0]]), where([1, paddles[1]])]
    const since = (hits: number[]) => Math.min(...hits.map((hit) => (s >= hit ? s - hit : 99)))
    const [me, them] = [since([HITS[1], HITS[3], PART, AGAIN]), since([HITS[0], HITS[2], HITS[4], ANSWER])]
    // Where this player has hit them, a rose opens.
    for (const hit of [HITS[1], HITS[3], PART, AGAIN]) {
      const at = paddles[0].find(([time]) => time === hit)!
      const [x, y] = place(l.field, 0, at[1] * 0.86)
      rose(g, x + l.long * 0.16, y, l.long * 0.6, (s - hit) / 1.9, hit)
    }
    ribbons(g, v, l, t)
    // The next two come out of the rose before the serve.
    const soon = s > LOOP - 0.9 ? ease((s - LOOP + 0.9) / 0.9) : 0
    const now = soon ? balls(v, l, (round + 1) * LOOP) : balls(v, l, t)
    now.forEach(({ at }, i) => { if (at) ball(g, at, l.long * 0.085 * (soon || 1), i) })
    paddle(g, ...mine, l.long, '#7d1047', Math.exp(-me * 5))
    paddle(g, ...theirs, l.long, '#c24a16', Math.exp(-them * 5))
    // Behind the words only a hint of all this is left.
    g.globalCompositeOperation = 'destination-out'
    const [soft, title, words] = [v.tall ? 10 : 34, v.box('h2'), v.box('.words')]
    if (!v.tall) shade(g, { ...title, h: title.h * 0.9 }, '#000000', 0.55, soft)
    shade(g, { ...words, y: title.y + title.h, h: words.y + words.h - title.y - title.h }, '#000000', 0.9, soft)
    g.globalCompositeOperation = 'source-over'
    screen.save()
    screen.setTransform(1, 0, 0, 1, 0, 0)
    screen.drawImage(g.canvas, 0, 0)
    screen.restore()
  },
}

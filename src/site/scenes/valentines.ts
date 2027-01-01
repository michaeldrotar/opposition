import { venus } from '../../art-valentines'
import { along, apart, bar, between, blank, chance, clamp, dot, ease, fill, glow, lerp, line, oval, place, shade, sheet, shine, spread, stars, TAU, wrap, type Field, type G, type Point, type Scene, type View } from './pen'

/* Double star: at dawn, over the rose that Venus draws around the Earth, two balls circle each other and braid their ribbons, until a boost parts them. */

/** From the shadow to the light on each ribbon, and its ball. */
const SATIN = [[[142, 8, 52], [214, 26, 78], [255, 134, 156]], [[186, 96, 8], [242, 156, 30], [255, 226, 150]]]
/** `k` from 0 to 1 is how much light falls on it. */
const satin = (i: number, k: number) => {
  const half = k < 0.5 ? 0 : 1
  return `rgb(${SATIN[i][half].map((v, n) => Math.round(lerp(v, SATIN[i][half + 1][n], k * 2 - half))).join()})`
}

/* The match: `LOOP` seconds from one serve to the next. This player is at `u` 0, and the first hit is the other’s. */
const LOOP = 13.4
const HITS = [0.95, 2.45, 3.95, 5.45, 6.95, 8.45]
const PART = HITS[5]
/** After the boost: the ball that it took along comes back twice, and gets past the other player at last. The one that it left behind already did. */
const [ANSWER, AGAIN, LAST, MISS] = [PART + 0.85, PART + 2.35, PART + 3.5, PART + 1.9]
const OUT = 1.12
/** How much of the court’s height the match takes. */
const HIGH = 0.86

/** One way: from when and where to when and where, and how much it bends. */
type Leg = [t0: number, from: Point, t1: number, to: Point, bend: number]
const flight = (legs: Leg[], t: number): Point | null => {
  const leg = legs.find(([t0, , t1]) => t0 <= t && t < t1)
  if (!leg) return null
  const [t0, from, t1, to, bend] = leg
  const k = (t - t0) / (t1 - t0)
  const [u, v] = between(from, to, k)
  return [u, v + bend * Math.sin(k * Math.PI)]
}
/** Where everything goes between two serves, which is a little different each time. `from`: where on the court the serve is. */
function plan(round: number, from: number) {
  const spots = HITS.map((_, i) => (chance(round * 13 + i) * 2 - 1) * (i === 5 ? 0.248 : 0.62))
  const up = chance(round + 3) < 0.5 ? 1 : -1
  const [answer, again, miss, last] = [0.66 * up, 0.3 * up * chance(round + 5), -0.74 * up, -0.55 * up]
  const both = HITS.map((t1, i): Leg => [i ? HITS[i - 1] : 0, i ? [i % 2, spots[i - 1]] : [from, 0], t1, [1 - (i % 2), spots[i]], (chance(round * 7 + i + 40) - 0.5) * 0.7])
  // On their own, each starts from where it met the paddle.
  const alone = (gap: number): Leg[][] => [
    [[PART, [0, spots[5] + gap], ANSWER, [1, answer], -0.25 * up], [ANSWER, [1, answer], AGAIN, [0, again], 0.2], [AGAIN, [0, again], LAST + 0.14, [OUT, last], 0.15 * up]],
    [[PART, [0, spots[5] - gap], MISS + 0.2, [OUT, miss], 0]],
  ]
  /** When and where each paddle hits, or tries to. */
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
  const star = (k: number): Point => { const [dx, dy] = venus(k); return [x + dx * r, y + dy * r] }
  return { x, y, r, star, field, long: tall ? 66 : clamp(h * 0.17, 80, 150), far: tall ? 25 : clamp(h * 0.075, 38, 66), from: (x - field.x0) / (field.x1 - field.x0) }
}
type Layout = ReturnType<typeof layout>

/** Where both balls were at `t`, on the screen. `deep`: which of the two is in front. */
function balls({ field, far, from }: Layout, t: number): { at: Point | null; deep: number }[] {
  const s = wrap(t, LOOP)
  const { both, alone } = plan(Math.floor(t / LOOP), from)
  if (s >= PART) return alone((Math.sin(turnAt(PART)) * far * 2) / (field.y1 - field.y0) / HIGH).map((legs) => {
    const at = flight(legs, s)
    return { at: at && place(field, at[0], at[1] * HIGH), deep: 0 }
  })
  const [u, across] = flight(both, s)!
  const [x, y] = place(field, u, across * HIGH)
  // They line up on their way to a paddle.
  const line = ease(Math.min(x - field.x0, field.x1 - x) / (far * 3))
  return [0, Math.PI].map((half) => { const a = turnAt(s) + half; return { at: [x + Math.cos(a) * far * line, y + Math.sin(a) * far], deep: Math.cos(a) } })
}

/** Both ribbons, the one in front over the other. Each narrows towards its end and shows more or less of its shiny side as it turns. */
function ribbons(g: G, { tall }: View, l: Layout, t: number) {
  const [n, secs, wide] = [tall ? 54 : 84, 1.55, l.long * (tall ? 0.17 : 0.19)]
  // It begins with the serve.
  const start = Math.floor(t / LOOP) * LOOP
  const past = Array.from({ length: n + 1 }, (_, i) => { const at = t - secs * (1 - i / n); return at < start ? null : balls(l, at) })
  const parts = [0, 1].flatMap((i) => past.slice(1).flatMap((now, k) => {
    const [from, to] = [past[k]?.[i].at, now?.[i].at]
    if (!now || !from || !to) return []
    const twist = (k: number) => Math.cos((t - secs * (1 - k / n)) * 4.3 + i * 1.9)
    const half = (k: number) => (wide / 2) * Math.min(1, (k / n) * 1.5) * (0.5 + 0.5 * Math.abs(twist(k)))
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
    const d = Math.hypot(dx, dy) || 1
    const [ux, uy] = [dx / d, dy / d]
    // A little longer on both sides, so that no line shows between two parts.
    const corner = ([x, y]: Point, along: number, half: number): Point => [x + ux * along - uy * half, y + uy * along + ux * half]
    const [h0, h1] = [half(k), half(k + 1)]
    return [{ deep: now[i].deep, color: satin(i, 0.5 + 0.5 * twist(k + 1)), corners: [corner(from, -0.7, h0), corner(to, 0.7, h1), corner(to, 0.7, -h1), corner(from, -0.7, -h0)] }]
  }))
  const add = (corners: Point[], down = 0) => {
    corners.forEach(([x, y], i) => (i ? g.lineTo(x, y + down) : g.moveTo(x, y + down)))
    g.closePath()
  }
  g.fillStyle = '#6d0d3c'
  g.globalAlpha = 0.13
  g.beginPath()
  for (const { corners } of parts) add(corners, l.long * 0.09)
  g.fill()
  g.globalAlpha = 1
  for (const { corners, color } of parts.sort((a, b) => a.deep - b.deep)) {
    g.fillStyle = color
    g.beginPath()
    add(corners)
    g.fill()
  }
}
function ball(g: G, [x, y]: Point, r: number, i: number) {
  glow(g, x, y, r * 4.2, i ? '#fff0c0' : '#ffe0e6', 0.95)
  dot(g, x, y, r, spread(g, x - r * 0.35, y - r * 0.4, 0, x, y, r, [[0, '#ffffff'], [0.25, satin(i, 0.95)], [0.62, satin(i, 0.5)], [1, satin(i, 0)]]))
}
/** The reward: `k` from 0 to 1 is how far it has opened and faded. */
function rose(g: G, x: number, y: number, r: number, k: number, turn: number) {
  if (k <= 0 || k >= 1) return
  for (const [n, out, size, late, edge, deep] of [[5, 0.46, 0.5, 0, '#f0476f', '#7d0a34'], [5, 0.29, 0.37, 0.04, '#ff6c8a', '#93103c'], [5, 0.16, 0.25, 0.08, '#ff93a6', '#a8184a'], [3, 0.06, 0.14, 0.12, '#ffc2c4', '#c02a58']] as const) {
    const wide = 1 - (1 - clamp((k - late) / 0.35)) ** 3
    const open = r * wide
    // Dark where a petal comes out from under the next ones, and light at its edge.
    const petal = spread(g, x, y, open * out * 0.6, x, y, Math.max(1, open * (out + size)), [[0, deep], [0.85, edge], [1, '#ffc4cc']])
    g.globalAlpha = 0.92 * Math.min(1, k * 8) * (1 - ease((k - 0.45) / 0.55))
    for (let i = 0; i < n; i++) {
      const angle = turn + (i * TAU) / n + size * 9 - 0.5 * (1 - wide)
      oval(g, x + Math.cos(angle) * out * open, y + Math.sin(angle) * out * open, size * open * 0.94, size * open * 1.12, angle, petal)
    }
  }
  g.globalAlpha = 1
}
function paddle(g: G, [x, y]: Point, long: number, color: string, lit: number) {
  const wide = long * 0.13
  glow(g, x, y, long * (0.75 + 0.3 * lit), '#fff4ea', 0.7 + 0.3 * lit)
  bar(g, x - wide / 2, y - long / 2, wide, long, color)
  bar(g, x - wide * 0.28, y - long * 0.42, wide * 0.2, long * 0.84, 'rgba(255, 255, 255, 0.45)')
}
/** Clouds from edge to edge, seen from above. */
function clouds(g: G, { w, h }: View, base: number, size: number, color: string, seed: number) {
  g.beginPath()
  g.rect(0, base, w, h - base)
  for (let x = 0, i = seed; x < w + size; x += size * 0.7, i++) {
    const r = size * (0.45 + 0.5 * chance(i))
    g.moveTo(x + r, base + size * 0.2)
    g.arc(x, base + size * 0.2, r, 0, TAU)
  }
  g.fillStyle = color
  g.fill()
}

/** Everything that moves is drawn on its own first, so that it can give way to the words without a shadow on the sky. */
const above = sheet(0, 0)
function layer(screen: G) {
  const g = blank(above, screen.canvas.width, screen.canvas.height)
  g.setTransform(screen.getTransform())
  return g
}

export const valentines: Scene = {
  still: 3.6,
  top: '66, 10, 52',
  back(g, v) {
    const { w, h, tall } = v
    const { x, y, r, star } = layout(v)
    // It gets light right below the line at the top, however low the screen is.
    const day = Math.min(0.4, 185 / h)
    fill(g, v, [[0, '#5a1147'], [day / 2, '#a12c63'], [day, '#ee7c90'], [day + 0.28, '#ffb0a3'], [0.8, '#ffdcc6'], [1, '#fff1e2']])
    stars(g, { w, h: h * 0.34 }, tall ? 40 : 110, '#fff4e4', 8)
    // The sun is about to rise behind the rose.
    shine(g, () => glow(g, x, y, r * 1.9, '#ffd9a8', 0.55))
    // Threads from the sun’s side to the other, as fine as the lines on a banknote.
    g.strokeStyle = '#c2185b'
    g.lineWidth = 0.6
    g.globalAlpha = 0.16
    g.beginPath()
    for (let i = 0; i < 400; i++) { g.moveTo(...star(i / 400)); g.lineTo(...star(i / 400 + 1 / 26)) }
    g.stroke()
    g.lineJoin = 'round'
    for (const [width, color, a] of [[5, '#fff3e4', 0.75], [1.8, '#c2185b', 0.85]] as const) {
      g.globalAlpha = a
      line(g, along(900, star), color, width * (tall ? 0.7 : 1))
    }
    g.globalAlpha = 1
    const size = tall ? 54 : 110
    clouds(g, v, h - size * 0.62, size, 'rgba(255, 196, 178, 0.75)', 3)
    clouds(g, v, h - size * 0.28, size * 0.8, 'rgba(255, 240, 226, 0.95)', 30)
  },
  front(screen, v, t) {
    const l = layout(v)
    const { r, star, field, long } = l
    const g = layer(screen)
    const round = Math.floor(t / LOOP)
    const s = t - round * LOOP
    const { paddles } = plan(round, l.from)
    // Venus on her way.
    for (let i = 0; i <= 40; i++) glow(g, ...star(t / 90 - (40 - i) * 0.0006), r * 0.05, '#fff8e8', (i / 40) ** 2 * 0.5)
    glow(g, ...star(t / 90), r * 0.13, '#ffffff')

    // Where this player has hit them, a rose opens.
    for (const [hit, across] of paddles[0].slice(1, 5)) {
      const [x, y] = place(field, 0, across * HIGH)
      rose(g, x + long * 0.16, y, long * 0.6, (s - hit) / 1.9, hit)
    }
    ribbons(g, v, l, t)
    // The next two come out of the rose before the serve.
    const soon = ease((s - LOOP + 0.9) / 0.9)
    balls(l, soon ? (round + 1) * LOOP : t).forEach(({ at }, i) => { if (at) ball(g, at, long * 0.085 * (soon || 1), i) })
    paddles.forEach((moves, side) => {
      const i = Math.max(1, moves.findIndex(([time]) => time > s))
      const [[t0, v0], [t1, v1]] = [moves[i - 1], moves[i]]
      const last = moves.slice(1, 5).findLast(([time]) => time <= s)
      paddle(g, place(field, side, lerp(v0, v1, ease(((s - t0) / (t1 - t0) - 0.1) / 0.72)) * HIGH), long, side ? '#c24a16' : '#7d1047', last ? Math.exp((last[0] - s) * 5) : 0)
    })
    // Behind the words only a hint of all this is left.
    g.globalCompositeOperation = 'destination-out'
    const [soft, title, words] = [v.tall ? 10 : 34, v.box('h2'), v.box('.words')]
    const below = title.y + title.h
    if (!v.tall) shade(g, { ...title, h: title.h * 0.9 }, '#000000', 0.55, soft)
    shade(g, { ...words, y: below, h: words.y + words.h - below }, '#000000', 0.9, soft)
    apart(screen, () => {
      screen.resetTransform()
      screen.drawImage(above, 0, 0)
    })
  },
}

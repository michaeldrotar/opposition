import { along, apart, between, chance, clamp, dot, ease, glow, lerp, outline, shade, shape, sheet, shine, sprite, TAU, type G, type Point, type Scene, type View } from './pen'
import { bat, cloth, fruit, inset, leafOf, printOf, stitch, vine, weave } from './thanksgiving.cloth'
import { rallyAt, START, type Plant } from './thanksgiving.rally'

/* Harvest: a quilt of a sunset over fields, and all that is played on it is sewn on. */

const GOLD = '#ffd46e'
/** Everything is above the words. */
function courtOf({ w, tall, box }: View) {
  const [y0, y1] = [tall ? 96 : 112, box('.title').y - (tall ? 8 : 6)]
  const high = y1 - y0
  const edge = tall ? 20 : Math.max(34, w * 0.035)
  const long = clamp(high * 0.3, 54, 132)
  const place = ({ u, v }: { u: number; v: number }): Point => [lerp(edge, w - edge, u), lerp(y0 + long * 0.36, y1 - long * 0.36, (v + 1) / 2)]
  return { y1, high, long, size: clamp(high * 0.062, tall ? 10.5 : 13, 25), speed: (w - 2 * edge) / 1.25, place }
}
type Court = ReturnType<typeof courtOf>
/** The stitches that fields and hems are quilted with. */
const quilt = (g: G, { tall }: View, points: Point[], color: string, shade: number) => stitch(g, points, color, tall ? 1.2 : 1.7, tall ? 5 : 8, tall ? 4 : 6, { shade })

/* The land, from the far fields to the near one that the words are on. */
const ridge = (seed: number, k: number) => Math.sin(k * (4.2 + chance(seed)) + seed * 2.1) * 0.6 + Math.sin(k * (9.5 + chance(seed + 4)) + seed) * 0.22
const RIDGES = [
  { up: 0.36, sway: 0.1, wide: [170, 92], colors: ['#4b2a5e', '#693052', '#3a3566', '#7a3550', '#56305f'] },
  { up: 0.21, sway: 0.075, wide: [215, 104], colors: ['#8a3b34', '#38585a', '#a5552c', '#5d2f55', '#7c6a2e', '#2f4b58'] },
  { up: 0.07, sway: 0.05, wide: [280, 130], colors: ['#c98a2b', '#3f6a4a', '#a8432c', '#d6a53c', '#24535a', '#7e2742', '#6d8436'] },
]
/** How high the near field is at `x`. It is as round as the name on it. */
const nearAt = ({ w, tall }: View, { y1 }: Court, x: number) => y1 - (tall ? 5 : 12) + (tall ? 26 : clamp(w * 0.055, 40, 90)) * (1 - Math.cos((x / w - 0.5) * Math.PI))
const SUN = ['#fff0c0', '#ffd977', '#ffbd4f', '#ff9a3c', '#f4742f', '#d94f33', '#b53546', '#8b2a55', '#652a62', '#472a66', '#322a62', '#242755', '#1a2148', '#131a3c', '#0f1532', '#0d122b']

/** A sun of diamonds, all the way to the corners. */
function sun(g: G, { w, h, tall }: View, x: number, y: number) {
  const n = tall ? 24 : 32
  const grow = 1 + 3.5 / n
  const first = tall ? 34 : 62
  const r = (k: number) => first * grow ** k
  const on = (k: number, i: number): Point => [x + Math.sin((i / n) * TAU) * r(k), y - Math.cos((i / n) * TAU) * r(k)]
  dot(g, x, y, r(1), SUN[0])
  g.lineJoin = g.lineCap = 'round'
  for (let k = Math.ceil(Math.log(Math.hypot(w, h) / first) / Math.log(grow)); k >= 0; k--) {
    const big = r(k + 1) - r(k)
    const far = Math.log(r(k) / first) / Math.log((tall ? 640 : 1100) / first)
    const [seams, thread] = [new Path2D(), new Path2D()]
    for (let i = 0; i < n; i++) {
      const a = i + (k % 2) / 2
      const points = [on(k, a), on(k + 1, a + 0.5), on(k + 2, a), on(k + 1, a - 0.5)]
      if ([points.map(([px]) => px / w), points.map(([, py]) => py / y)].some((all) => Math.max(...all) < 0 || Math.min(...all) > 1)) continue
      shape(g, points, SUN[Math.round(clamp(far + 0.035 * (chance(k * 41 + i) - 0.5)) * (SUN.length - 1))])
      // Far out it is too dark for a print.
      if (far < 0.7) {
        g.fillStyle = printOf([0, 1, 0, 4, 6, 0, 3][Math.floor(chance(k * 7 + (i % 2)) * 7)], far < 0.35 ? 'rgba(150, 40, 10, .2)' : 'rgba(255, 220, 190, .12)', (a / n) * 6.28, clamp(big / 60, 0.35, 1))
        g.fill()
      }
      for (const [path, all] of [[seams, points], [thread, inset(points, big * 0.17)]] as const) path.addPath(new Path2D(`M${all.join('L')}Z`))
    }
    // Dark where they are sewn together.
    g.strokeStyle = 'rgba(26, 6, 38, .12)'
    for (const wide of [0.34, 0.2, 0.09]) { g.lineWidth = clamp(big, 12, 40) * wide; g.stroke(seams) }
    if (big < 13) continue
    const dash = clamp(big * 0.09, 3, 6)
    g.setLineDash([dash, dash])
    g.strokeStyle = far < 0.35 ? 'rgba(255, 246, 214, .5)' : 'rgba(217, 167, 176, .5)'
    g.lineWidth = clamp(big * 0.022, 0.8, 1.5)
    g.stroke(thread)
    g.setLineDash([])
  }
}
/** The same picture is needed again when the letters have loaded, and takes longer than all the rest. */
let sky: { name: string; picture: HTMLCanvasElement } | undefined
function setSun(g: G, v: View, x: number, y: number) {
  const [w, h, sharp] = [v.w, Math.ceil(y), g.getTransform().a]
  const name = [w, h, sharp].join()
  if (sky?.name !== name) sky = { name, picture: sheet(Math.ceil(w * sharp), Math.ceil(h * sharp), (s) => { s.scale(sharp, sharp); sun(s, v, x, y) }) }
  g.drawImage(sky.picture, 0, 0, sky.picture.width / sharp, sky.picture.height / sharp)
}
/** Fields side by side, up to the edge of the ridge before them. */
function fields(g: G, v: View, { y1, high }: Court, i: number) {
  const { up, sway, colors, wide: [broad, narrow] } = RIDGES[i]
  const { w, tall } = v
  const wide = tall ? narrow : broad
  const deep = high * 0.26 + 60
  const on = (x: number, down = 0): Point => [x, y1 - high * (up + sway * ridge(i + 3, x / w)) + 6 + down]
  const seam = (j: number, low = 0) => (j - 0.7 + 0.42 * (chance(j * 3 + i) - 0.5) + low * (chance(j * 5 + i + 2) - 0.5)) * wide
  for (let j = 0; j < Math.ceil(w / wide) + 2; j++) {
    const [a, b, c, d] = [seam(j), seam(j + 1), seam(j + 1, 0.75), seam(j, 0.75)]
    const top = along(12, (k) => on(lerp(a, b, k)))
    const points = [...top, on(c, deep), on(d, deep)]
    const kind = Math.floor(chance(j * 11 + i * 5) * 5)
    apart(g, () => {
      g.shadowColor = 'rgba(6, 0, 16, .5)'
      g.shadowBlur = 10
      g.shadowOffsetY = -3
      cloth(g, points, colors[(j * 2 + i) % colors.length], 'rgba(255, 236, 200, .13)', [1, 5, 3, 2, 4][kind], tall ? 5 : 9, tall ? 0.6 : 0.9, 0.3 * (chance(j + i) - 0.5))
      // Furrows, or the edge of the patch.
      outline(g, points, true)
      g.clip()
      g.globalAlpha = 0.6
      const rows = kind % 2 ? 7 : 8
      for (let k = 1; k < rows; k++) {
        const q = k / rows
        quilt(g, v, kind % 2 ? top.map(([x, y], n) => [lerp(x, lerp(d, c, n / 12), q), y + q * deep]) : [on(lerp(a, b, q)), on(lerp(d, c, q), deep)], '#f5d79a', 0.25)
      }
    })
  }
  g.globalAlpha = 0.9
  stitch(g, along(60, (k) => on(k * w, tall ? 5 : 8)), '#ffe9bd', tall ? 1.6 : 2.4, tall ? 6 : 10, tall ? 4 : 7)
  g.globalAlpha = 1
}

/** Where what a player has won goes. */
function pocketOf({ w, tall, box }: View, side: number) {
  // On a phone, beside the button. Elsewhere beside the name.
  const [name, button] = [box('.title'), box('.play')]
  const wide = tall ? clamp(button.x - 34, 40, 64) : clamp(Math.min(name.x * 0.42, name.h * 0.62), 40, 136)
  const x = (tall ? button.x : name.x) * 0.5
  return { x: side ? w - x : x, y: tall ? button.y + button.h / 2 - wide * 0.2 : name.y + name.h * 0.42, wide }
}
function pocket(g: G, { x, y, wide }: ReturnType<typeof pocketOf>, color: string, thread: string) {
  const size = Math.ceil(wide * 1.4)
  g.drawImage(sprite(`pocket ${color} ${size}`, size * 2, size * 2, (s) => {
    s.scale(2, 2)
    const at = (points: Point[]) => points.map(([px, py]): Point => [size / 2 + px * wide, (0.2 + py) * wide])
    const points = at([[-0.5, 0], [0.5, 0], [0.5, 0.6624], [0, 0.92], [-0.5, 0.6624]])
    const sew = (line: Point[], close: boolean) => stitch(s, line, thread, wide * 0.018, wide * 0.055, wide * 0.035, { close })
    s.shadowColor = 'rgba(70, 30, 10, .55)'
    s.shadowBlur = wide * 0.12
    s.shadowOffsetY = wide * 0.05
    cloth(s, points, color, 'rgba(255, 255, 255, .1)', 5, wide * 0.06, 0.6)
    for (const d of [0.05, 0.1]) sew(inset(points, wide * d), true)
    sew(at([[-0.42, 0.2], [0.42, 0.2]]), false)
  }), x - size / 2, y - wide * 0.2, size, size)
}
/** Threads that stand out around a place, from `r0` to `r1`, each turned by `turn` from the last. */
function spark(g: G, [x, y]: Point, n: number, turn: number, start: number, r0: number, r1: number, color: (i: number) => string, wide: number) {
  for (let i = 0; i < n; i++) {
    const [c, s] = [Math.cos(start + i * turn), Math.sin(start + i * turn)]
    stitch(g, [[x + c * r0, y + s * r0], [x + c * r1, y + s * r1]], color(i), wide, 99, 0)
  }
}

export const thanksgiving: Scene = {
  still: 19.44,
  start: START,
  top: '13, 16, 40',
  back(g, v) {
    const { w, h, tall } = v
    const court = courtOf(v)
    const { y1 } = court
    setSun(g, v, w / 2, y1 - court.high * 0.16)
    // Stars in cross-stitch, where the sky is dark.
    for (let i = 0; i < (tall ? 40 : 110); i++) {
      const [x, y] = [chance(i + 1) * w, chance(i + 200) * y1 * 0.8]
      const far = Math.hypot(x - w / 2, y - y1) / Math.hypot(w / 2, y1)
      const r = (tall ? 1.6 : 2.2) + 3.4 * chance(i + 60) ** 3
      g.globalAlpha = clamp((far - 0.5) * 4) * (0.55 + 0.45 * chance(i + 9))
      spark(g, [x, y], 2, Math.PI / 2, 0, -r, r, () => '#fff1cf', 1.3)
      if (r > 3.6) spark(g, [x, y], 2, Math.PI / 2, Math.PI / 4, -r * 0.6, r * 0.6, () => GOLD, 1.1)
    }
    g.globalAlpha = 1
    for (const i of RIDGES.keys()) fields(g, v, court, i)
    // The near field is plain, for the words.
    const edge = (down = 0) => along(60, (k) => { const x = lerp(-20, w + 20, k); return [x, nearAt(v, court, x) + down] })
    apart(g, () => {
      g.shadowColor = 'rgba(20, 0, 20, .6)'
      g.shadowBlur = 22
      shape(g, [...edge(), [w + 20, h + 20], [-20, h + 20]], '#f6e3b8')
    })
    // Quilted along its edge, but not where the words are.
    g.drawImage(sheet(w * 2, h * 2, (l) => {
      l.scale(2, 2)
      for (let i = 1; i < 16; i++) quilt(l, v, edge(i * (tall ? 26 : 42)), '#cf9f55', 0)
      l.globalCompositeOperation = 'destination-out'
      for (const of of ['.title h2 svg', '.twist', '.act', '.win']) shade(l, v.box(of), '#000', 1, tall ? 14 : 34)
    }), 0, 0, w, h)
    stitch(g, edge(tall ? 5 : 9), '#a8432c', tall ? 2 : 3, tall ? 8 : 13, tall ? 5 : 8, { shade: 0.2 })
    weave(g, w, h)
  },
  front(g, v, t) {
    const { tall } = v
    const court = courtOf(v)
    const { long, size, place } = court
    const r = rallyAt(t)
    const { now, point, paddles, hit } = r
    const ballAt = (time: number) => place(r.ball(time))

    // Vines grow from the fields up to the fruit.
    for (const p of point.plants) {
      const [x, y] = place(p)
      const [grown, ripe, left] = [r.grown(p), r.ripeness(p), clamp((p.taken + 1.5 - now) / 0.8)]
      const foot = x + (p.u < 0.5 ? -1 : 1) * size * 2.2
      const way = along(26, (k) => [
        lerp(foot, x, ease(k)) + Math.sin(k * 7.5 + p.u * 9) * size * 0.95 * (1 - k) + Math.sin(t * 0.8 + p.u * 30 + k * 2) * size * 0.12 * k,
        // Out of the seam of the near field.
        lerp(nearAt(v, court, foot) - size * 0.1, y + size * 0.8, k),
      ])
      vine(g, way, size, grown, left)
      if (now >= p.taken || grown <= 0.12) continue
      const [fx, fy] = way[Math.max(1, Math.round(26 * grown))]
      if (ripe > 0.95) shine(g, () => glow(g, x, y, size * 3.2, '#ffd98a', 0.35))
      fruit(g, fx, fy - size * 0.8, size * (0.3 + 0.7 * grown) * (0.8 + 0.2 * ripe), p.kind, ripe, left, Math.sin(t * 0.9 + p.u * 20) * 0.07)
    }

    // The way of the ball is a thread.
    const length = (points: Point[]) => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0)
    const end = Math.min(now, point.over)
    const from = Math.max(0, end - 3.4)
    const way = along(150, (k) => ballAt(lerp(from, end, k)))
    // Stitches stay where they are, so they are counted from the serve.
    let off = from && length(along(240, (k) => ballAt(from * k)))
    const wide = tall ? 2.2 : 3.4
    for (let i = 0; i < 10; i++) {
      const part = way.slice(i * 15, i * 15 + 16)
      g.globalAlpha = clamp((point.long - now) / 1.4) * ((i + 1) / 10) ** 1.3
      stitch(g, part, GOLD, wide, wide * 4.2, wide * 2.2, { off, shade: 0.5 })
      off += length(part)
    }
    g.globalAlpha = 1

    // What each has won: it goes into their pocket.
    const pockets = [0, 1].map((side) => pocketOf(v, side))
    const won = ({ kind }: Plant, [x, y]: Point, grown = 0, turn = 0) => fruit(g, x, y, size * (0.84 + 0.35 * grown), kind, 1, 1, turn)
    const nest = (side: number, i: number, n: number): Point => { const { x, y, wide } = pockets[side]; return [x + (i - (n - 1) / 2) * wide * 0.2, y - wide * (0.03 + 0.05 * ((i + 1) % 2))] }
    // What was won last stays in its pocket until there is more.
    const old = r.before
    const sinks = old?.who === point.who ? size * 1.6 * ease((now - point.over) / 0.5) : 0
    old?.won.forEach((p, i, { length }) => { const [x, y] = nest(old.who, i, length); won(p, [x, y + sinks], 0, (i - 1) * 0.2) })
    // In front of the pockets until they have almost landed.
    const land = (inFront: boolean) => point.won.forEach((p, i, { length }) => {
      const k = clamp((now - point.over - i * 0.13) / 0.95)
      if (now < p.taken || (k > 0 && k < 0.85) !== inFront) return
      const start = ballAt(Math.max(0, end - ((i + 1) * size * 1.75) / court.speed))
      if (!k) return won(p, start)
      const e = ease(k)
      const high = Math.sin(e * Math.PI)
      const [x, y] = between(start, nest(point.who, i, length), e)
      const across = tall ? lerp(start[0], nest(point.who, i, length)[0], 1 - (1 - k) ** 4) : x
      won(p, [across, y - high * (tall ? 46 : 120)], high, (i - 1) * 0.2 * e + (1 - e) * e * 5)
    })
    land(false)
    pocket(g, pockets[0], '#1d4f63', '#a9dcf0')
    pocket(g, pockets[1], '#9c3a24', '#ffcf9a')
    land(true)

    // A burst of threads where a fruit comes off.
    for (const p of point.won) {
      const ago = (now - p.taken) / 0.55
      if (ago < 0 || ago > 1) continue
      g.globalAlpha = 1 - ago
      spark(g, place(p), 12, TAU / 12, p.u, size * (1.2 + 2.6 * ease(ago)), size * (1.7 + 3.2 * ease(ago)), (i) => (i % 2 ? '#fff3cf' : GOLD), wide * 0.9)
      g.globalAlpha = 1
    }
    if (r.flying) {
      const [x, y] = ballAt(now)
      const big = long * 0.095 * (old ? clamp(now * 5) : 1)
      shine(g, () => glow(g, x, y, big * 6, '#ffe9b0', 0.8))
      g.drawImage(sprite('pearl', 96, 96, (s) => {
        s.shadowColor = 'rgba(10, 0, 20, .7)'
        s.shadowBlur = 10
        s.shadowOffsetY = 5
        dot(s, 48, 48, 30, '#fffdf6')
        // An edge, for when it waits in front of the sun.
        s.shadowColor = 'transparent'
        s.strokeStyle = '#8c3a3c'
        s.lineWidth = 3.5
        s.stroke()
      }), x - big * 1.6, y - big * 1.6, big * 3.2, big * 3.2)
    }

    // The reward: leaves whirl up along the way of this player’s paddle.
    for (const h of r.hits.filter((h, i) => h.side === 0 && i >= 2 && i % 4 < 2)) {
      const since = now - h.at + 0.2
      if (since < 0 || since > 2) continue
      for (let i = 0; i < 26; i++) {
        const k = chance(i + h.at)
        const ago = since - k * 0.2
        if (ago < 0) continue
        const slow = 1 - Math.exp(-ago * 2.2)
        const [x, y] = place({ u: 0, v: lerp(h.v * -0.2, h.v, k) })
        const turn = i * 2.4 + ago * (chance(i + 50) - 0.3) * 6
        g.globalAlpha = clamp(ago * 9) * clamp((1.6 - ago) / 0.7)
        leafOf(g, x + slow * (tall ? 60 : 170) * chance(i + 9), y + (chance(i + 20) - 0.5) * slow * (tall ? 60 : 130) + ago * ago * 12, long * (0.12 + 0.1 * chance(i + 70)), turn, ['#e07a2b', '#b5332c', '#e8b13c', '#8c2740'][i % 4], 0.4 + 0.6 * Math.abs(Math.cos(turn * 0.8)))
      }
      g.globalAlpha = 1
    }
    for (const [u, color, thread] of [[0, '#6fc4ff', '#2f86b5'], [1, '#ff8a5c', '#d4582c']] as const) bat(g, ...place({ u, v: paddles[u] }), long, color, thread, hit?.side === u ? Math.exp(-hit.ago * 5) : 0)
  },
}

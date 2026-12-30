import { chance, clamp, ease, glow, lerp, shade, sprite, type G, type Scene, type View } from '../scenes'
import { bat, cloth, fruit, inset, leafOf, line, printOf, stitch, vine, weave, type Dot } from './thanksgiving.cloth'
import { rallyAt, START } from './thanksgiving.rally'

/* Harvest: a quilt of a sunset over fields, and all that is played on it is sewn on. */

const GOLD = '#ffd46e'
interface Court { x0: number; x1: number; y0: number; y1: number; long: number; size: number }
/** Everything is above the words. */
function courtOf({ w, tall, box }: View): Court {
  const [y0, y1] = [tall ? 96 : 112, box('.title').y - (tall ? 8 : 6)]
  const high = y1 - y0
  return { x0: tall ? 20 : Math.max(34, w * 0.035), x1: w - (tall ? 20 : Math.max(34, w * 0.035)), y0, y1, long: clamp(high * 0.3, 54, 132), size: clamp(high * 0.062, tall ? 10.5 : 13, 25) }
}
const place = ({ x0, x1, y0, y1, long }: Court, u: number, v: number): Dot => [lerp(x0, x1, u), lerp(y0 + long * 0.36, y1 - long * 0.36, (v + 1) / 2)]

/* The land, from the far fields to the near one that the words are on. */
const ridge = (seed: number, k: number) => Math.sin(k * (4.2 + chance(seed)) + seed * 2.1) * 0.6 + Math.sin(k * (9.5 + chance(seed + 4)) + seed) * 0.22
const RIDGES = [{ up: 0.36, sway: 0.1 }, { up: 0.21, sway: 0.075 }, { up: 0.07, sway: 0.05 }]
/** How high the land is at `x`, for each of the ridges and then for the near field. */
function landAt(v: View, court: Court, i: number, x: number) {
  const high = court.y1 - court.y0
  // The near one is as round as the name on it.
  if (i === 3) return court.y1 - (v.tall ? 5 : 12) + (v.tall ? 26 : clamp(v.w * 0.055, 40, 90)) * (1 - Math.cos((x / v.w - 0.5) * Math.PI))
  const { up, sway } = RIDGES[i]
  return court.y1 - high * (up + sway * ridge(i + 3, x / v.w)) + 6
}
const FIELDS = [
  ['#4b2a5e', '#693052', '#3a3566', '#7a3550', '#56305f'],
  ['#8a3b34', '#38585a', '#a5552c', '#5d2f55', '#7c6a2e', '#2f4b58'],
  ['#c98a2b', '#3f6a4a', '#a8432c', '#d6a53c', '#24535a', '#7e2742', '#6d8436'],
] as const
const SUN = ['#fff0c0', '#ffd977', '#ffbd4f', '#ff9a3c', '#f4742f', '#d94f33', '#b53546', '#8b2a55', '#652a62', '#472a66', '#322a62', '#242755', '#1a2148', '#131a3c', '#0f1532', '#0d122b'] as const

/** A sun of diamonds, all the way to the corners. */
function sun(g: G, v: View, x: number, y: number) {
  const n = v.tall ? 24 : 32
  const grow = 1 + 3.5 / n
  const r = (k: number) => (v.tall ? 34 : 62) * grow ** k
  const at = (k: number, i: number): Dot => [x + Math.sin((i / n) * Math.PI * 2) * r(k), y - Math.cos((i / n) * Math.PI * 2) * r(k)]
  const rings = Math.ceil(Math.log(Math.hypot(v.w, v.h) / r(0)) / Math.log(grow))
  g.fillStyle = SUN[0]
  g.beginPath()
  g.arc(x, y, r(1), 0, 7)
  g.fill()
  g.lineJoin = g.lineCap = 'round'
  for (let k = rings; k >= 0; k--) {
    const big = r(k + 1) - r(k)
    const far = Math.log(r(k) / r(0)) / Math.log((v.tall ? 640 : 1100) / r(0))
    const [seams, thread] = [new Path2D(), new Path2D()]
    for (let i = 0; i < n; i++) {
      const a = i + (k % 2) / 2
      const points: Dot[] = [at(k, a), at(k + 1, a + 0.5), at(k + 2, a), at(k + 1, a - 0.5)]
      if (points.every(([, py]) => py > y) || points.every(([px]) => px < 0) || points.every(([px]) => px > v.w) || points.every(([, py]) => py < 0)) continue
      line(g, points, true)
      g.fillStyle = SUN[Math.round(clamp(far + 0.035 * (chance(k * 41 + i) - 0.5)) * (SUN.length - 1))]
      g.fill()
      // Far out it is too dark for a print.
      if (far < 0.7) {
        g.fillStyle = printOf([0, 1, 0, 4, 6, 0, 3][Math.floor(chance(k * 7 + (i % 2)) * 7)], far < 0.35 ? 'rgba(150, 40, 10, .2)' : 'rgba(255, 220, 190, .12)', (a / n) * 6.28, clamp(big / 60, 0.35, 1))
        g.fill()
      }
      for (const [path, all] of [[seams, points], [thread, inset(points, big * 0.17)]] as const) { all.forEach((p, j) => (j ? path.lineTo(...p) : path.moveTo(...p))); path.closePath() }
    }
    // Dark where they are sewn together.
    g.strokeStyle = 'rgba(26, 6, 38, .12)'
    for (const wide of [0.34, 0.2, 0.09]) { g.lineWidth = clamp(big, 12, 40) * wide; g.stroke(seams) }
    if (big < 13) continue
    g.setLineDash([clamp(big * 0.09, 3, 6), clamp(big * 0.09, 3, 6)])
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
  if (sky?.name !== name) {
    sky = { name, picture: Object.assign(document.createElement('canvas'), { width: Math.ceil(w * sharp), height: Math.ceil(h * sharp) }) }
    const s = sky.picture.getContext('2d')!
    s.scale(sharp, sharp)
    sun(s, v, x, y)
  }
  g.drawImage(sky.picture, 0, 0, sky.picture.width / sharp, sky.picture.height / sharp)
}
/** Fields side by side, up to the edge of the ridge before them. */
function fields(g: G, v: View, court: Court, i: number) {
  const colors = FIELDS[i]
  const wide = (v.tall ? [92, 104, 130] : [170, 215, 280])[i]
  const n = Math.ceil(v.w / wide) + 2
  const seam = (j: number, low: boolean) => (j - 0.7 + 0.42 * (chance(j * 3 + i) - 0.5) + (low ? 0.75 * (chance(j * 5 + i + 2) - 0.5) : 0)) * wide
  const deep = (court.y1 - court.y0) * 0.26 + 60
  for (let j = 0; j < n; j++) {
    const [a, b, c, d] = [seam(j, false), seam(j + 1, false), seam(j + 1, true), seam(j, true)]
    const top = Array.from({ length: 13 }, (_, k): Dot => { const x = lerp(a, b, k / 12); return [x, landAt(v, court, i, x)] })
    const low = (x: number): Dot => [x, landAt(v, court, i, x) + deep]
    const points = [...top, low(c), low(d)]
    const color = colors[(j * 2 + i) % colors.length]
    const kind = Math.floor(chance(j * 11 + i * 5) * 5)
    g.save()
    g.shadowColor = 'rgba(6, 0, 16, .5)'
    g.shadowBlur = 10
    g.shadowOffsetY = -3
    line(g, points, true)
    g.fillStyle = color
    g.fill()
    g.restore()
    cloth(g, points, color, { print: [1, 5, 3, 2, 4][kind], ink: 'rgba(255, 236, 200, .13)', puff: v.tall ? 5 : 9, turn: 0.3 * (chance(j + i) - 0.5), scale: v.tall ? 0.6 : 0.9 })
    // Furrows, or the edge of the patch.
    g.save()
    line(g, points, true)
    g.clip()
    g.globalAlpha = 0.6
    if (kind % 2) for (let k = 1; k < 7; k++) stitch(g, top.map(([x, y], q): Dot => [x + (k / 7) * (lerp(d, c, q / 12) - x), y + (k / 7) * deep]), '#f5d79a', v.tall ? 1.2 : 1.7, v.tall ? 5 : 8, v.tall ? 4 : 6, { shade: 0.25 })
    else for (let k = 1; k < 8; k++) { const q = k / 8; stitch(g, [[lerp(a, b, q), landAt(v, court, i, lerp(a, b, q))], low(lerp(d, c, q))], '#f5d79a', v.tall ? 1.2 : 1.7, v.tall ? 5 : 8, v.tall ? 4 : 6, { shade: 0.25 }) }
    g.restore()
  }
  g.globalAlpha = 0.9
  stitch(g, Array.from({ length: 61 }, (_, k): Dot => { const x = (k / 60) * v.w; return [x, landAt(v, court, i, x) + (v.tall ? 5 : 8)] }), '#ffe9bd', v.tall ? 1.6 : 2.4, v.tall ? 6 : 10, v.tall ? 4 : 7)
  g.globalAlpha = 1
}

/** Where what a player has won goes. */
const pocketOf = (v: View, side: 0 | 1) => {
  // On a phone, beside the button. Elsewhere beside the name.
  const [name, button] = [v.box('.title'), v.box('.play')]
  const wide = v.tall ? clamp(button.x - 34, 40, 64) : clamp(Math.min(name.x * 0.42, name.h * 0.62), 40, 136)
  const x = (v.tall ? button.x : name.x) * 0.5
  return { x: side ? v.w - x : x, y: v.tall ? button.y + button.h / 2 - wide * 0.2 : name.y + name.h * 0.42, wide }
}
type Pocket = ReturnType<typeof pocketOf>
function pocket(g: G, { x, y, wide }: Pocket, color: string, thread: string) {
  const size = Math.ceil(wide * 1.4)
  const made = sprite(`pocket ${color} ${size}`, size * 2, size * 2, (s) => {
    s.scale(2, 2)
    sewPocket(s, { x: size / 2, y: wide * 0.2, wide }, color, thread)
  })
  g.drawImage(made, x - size / 2, y - wide * 0.2, size, size)
}
function sewPocket(g: G, { x, y, wide }: Pocket, color: string, thread: string) {
  const high = wide * 0.92
  const points: Dot[] = [[x - wide / 2, y], [x + wide / 2, y], [x + wide / 2, y + high * 0.72], [x, y + high], [x - wide / 2, y + high * 0.72]]
  g.save()
  g.shadowColor = 'rgba(70, 30, 10, .55)'
  g.shadowBlur = wide * 0.12
  g.shadowOffsetY = wide * 0.05
  line(g, points, true)
  g.fillStyle = color
  g.fill()
  g.restore()
  cloth(g, points, color, { print: 5, ink: 'rgba(255, 255, 255, .1)', puff: wide * 0.06, scale: 0.6 })
  for (const d of [0.05, 0.1]) stitch(g, inset(points, wide * d), thread, wide * 0.018, wide * 0.055, wide * 0.035, { close: true })
  stitch(g, [[x - wide / 2 + wide * 0.08, y + wide * 0.2], [x + wide / 2 - wide * 0.08, y + wide * 0.2]], thread, wide * 0.018, wide * 0.055, wide * 0.035)
}

export const thanksgiving: Scene = {
  still: 19.44,
  start: START,
  top: '13, 16, 40',
  back(g, v) {
    const court = courtOf(v)
    setSun(g, v, v.w / 2, court.y1 - (court.y1 - court.y0) * 0.16)
    // Stars in cross-stitch, where the sky is dark.
    for (let i = 0; i < (v.tall ? 40 : 110); i++) {
      const [x, y] = [chance(i + 1) * v.w, chance(i + 200) * court.y1 * 0.8]
      const far = Math.hypot(x - v.w / 2, y - court.y1) / Math.hypot(v.w / 2, court.y1)
      const r = (v.tall ? 1.6 : 2.2) + 3.4 * chance(i + 60) ** 3
      g.globalAlpha = clamp((far - 0.5) * 4) * (0.55 + 0.45 * chance(i + 9))
      for (const turn of [0, Math.PI / 2]) stitch(g, [[x - Math.cos(turn) * r, y - Math.sin(turn) * r], [x + Math.cos(turn) * r, y + Math.sin(turn) * r]], '#fff1cf', 1.3, 99, 0)
      if (r > 3.6) for (const turn of [0.785, 2.356]) stitch(g, [[x - Math.cos(turn) * r * 0.6, y - Math.sin(turn) * r * 0.6], [x + Math.cos(turn) * r * 0.6, y + Math.sin(turn) * r * 0.6]], GOLD, 1.1, 99, 0)
    }
    g.globalAlpha = 1
    for (const i of [0, 1, 2]) fields(g, v, court, i)
    // The near field is plain, for the words.
    const edge = Array.from({ length: 61 }, (_, k): Dot => { const x = lerp(-20, v.w + 20, k / 60); return [x, landAt(v, court, 3, x)] })
    const near: Dot[] = [...edge, [v.w + 20, v.h + 20], [-20, v.h + 20]]
    g.save()
    g.shadowColor = 'rgba(20, 0, 20, .6)'
    g.shadowBlur = 22
    line(g, near, true)
    g.fillStyle = '#f6e3b8'
    g.fill()
    g.restore()
    // Quilted along its edge, but not where the words are.
    const lines = Object.assign(document.createElement('canvas'), { width: v.w * 2, height: v.h * 2 })
    const l = lines.getContext('2d')!
    l.scale(2, 2)
    for (let i = 1; i < 16; i++) stitch(l, edge.map(([x, y]): Dot => [x, y + i * (v.tall ? 26 : 42)]), '#cf9f55', v.tall ? 1.2 : 1.7, v.tall ? 5 : 8, v.tall ? 4 : 6, { shade: 0 })
    l.globalCompositeOperation = 'destination-out'
    for (const box of [v.box('.title h2 svg'), v.box('.twist'), v.box('.act'), v.box('.win')]) shade(l, box, '#000', 1, v.tall ? 14 : 34)
    g.drawImage(lines, 0, 0, v.w, v.h)
    stitch(g, edge.map(([x, y]): Dot => [x, y + (v.tall ? 5 : 9)]), '#a8432c', v.tall ? 2 : 3, v.tall ? 8 : 13, v.tall ? 5 : 8, { shade: 0.2 })
    weave(g, v.w, v.h, 0.7)
  },
  front(g, v, t) {
    const { tall } = v
    const court = courtOf(v)
    const { long, size } = court
    const r = rallyAt(t)
    const { now, point, paddles, hit } = r
    const on = (u: number, across: number) => place(court, u, across)

    // Vines grow from the fields up to the fruit.
    const grow = (p: (typeof point.plants)[number], grown: number, ripe: number, left: number, there: boolean) => {
      const [x, y] = on(p.u, p.v)
      const foot = x + (p.u < 0.5 ? -1 : 1) * size * 2.2
      // Out of the seam of the near field.
      const root: Dot = [foot, landAt(v, court, 3, foot) - size * 0.1]
      const n = 26
      const way = Array.from({ length: n + 1 }, (_, i): Dot => {
        const k = i / n
        const sway = Math.sin(t * 0.8 + p.u * 30 + k * 2) * size * 0.12 * k
        return [lerp(root[0], x, ease(k)) + Math.sin(k * 7.5 + p.u * 9) * size * 0.95 * (1 - k) + sway, lerp(root[1], y + size * 0.8, k)]
      })
      vine(g, way, size, grown, left)
      if (there && grown > 0.12) {
        const [fx, fy] = way[Math.max(1, Math.round(n * grown))]
        if (ripe > 0.95) { g.globalCompositeOperation = 'lighter'; glow(g, x, y, size * 3.2, '#ffd98a', 0.35); g.globalCompositeOperation = 'source-over' }
        fruit(g, fx, fy - size * 0.8, size * (0.3 + 0.7 * grown) * (0.8 + 0.2 * ripe), p.kind, ripe, left, Math.sin(t * 0.9 + p.u * 20) * 0.07)
      }
    }
    for (const p of point.plants) grow(p, r.grown(p), r.ripeness(p), clamp((p.taken + 1.5 - now) / 0.8), now < p.taken)

    // The way of the ball is a thread.
    const end = Math.min(now, point.over)
    const steps = 150
    const from = Math.max(0, end - 3.4)
    const way = Array.from({ length: steps + 1 }, (_, i): Dot => { const p = r.ball(lerp(from, end, i / steps)); return on(p.u, p.v) })
    const gone = clamp((point.long - now) / 1.4)
    // Stitches stay where they are, so they are counted from the serve.
    let off = 0
    for (let i = 1, last = on(0.5, 0); i <= 240 && from; i++) { const p = r.ball((from * i) / 240); const q = on(p.u, p.v); off += Math.hypot(q[0] - last[0], q[1] - last[1]); last = q }
    const wide = tall ? 2.2 : 3.4
    for (let i = 0; i < 10; i++) {
      const part = way.slice((i * steps) / 10, ((i + 1) * steps) / 10 + 1)
      g.globalAlpha = gone * ((i + 1) / 10) ** 1.3
      stitch(g, part, GOLD, wide, wide * 4.2, wide * 2.2, { off, shade: 0.5 })
      for (let j = 1; j < part.length; j++) off += Math.hypot(part[j][0] - part[j - 1][0], part[j][1] - part[j - 1][1])
    }
    g.globalAlpha = 1

    // What each has won: it goes into their pocket.
    const pockets = [pocketOf(v, 0), pocketOf(v, 1)] as const
    const speed = (court.x1 - court.x0) / 1.25
    const behind = (i: number): Dot => { const p = r.ball(Math.max(0, end - ((i + 1) * size * 1.75) / speed)); return on(p.u, p.v) }
    const nest = (side: 0 | 1, i: number, n: number): Dot => { const { x, y, wide } = pockets[side]; return [x + (i - (n - 1) / 2) * wide * 0.2, y - wide * (0.03 + 0.05 * ((i + 1) % 2))] }
    // What was won last stays in its pocket until there is more.
    const old = r.before
    const sinks = old?.who === point.who ? size * 1.6 * ease(clamp((now - point.over) / 0.5)) : 0
    old?.won.forEach((p, i, all) => { const [x, y] = nest(old.who, i, all.length); fruit(g, x, y + sinks, size * 0.84, p.kind, 1, 1, (i - 1) * 0.2) })
    const lands: (() => void)[] = []
    point.won.forEach((p, i, all) => {
      if (now < p.taken) return
      const k = clamp((now - point.over - i * 0.13) / 0.95)
      const [x0, y0] = behind(i)
      if (!k) return void fruit(g, x0, y0, size * 0.84, p.kind)
      const [x1, y1] = nest(point.who, i, all.length)
      const e = ease(k)
      const draw = () => fruit(g, lerp(x0, x1, tall ? 1 - (1 - k) ** 4 : e), lerp(y0, y1, e) - Math.sin(e * Math.PI) * (tall ? 46 : 120), size * (0.84 + 0.35 * Math.sin(e * Math.PI)), p.kind, 1, 1, (i - 1) * 0.2 * e + (1 - e) * e * 5)
      if (k < 0.85) lands.push(draw)
      else draw()
    })
    pocket(g, pockets[0], '#1d4f63', '#a9dcf0')
    pocket(g, pockets[1], '#9c3a24', '#ffcf9a')
    for (const draw of lands) draw()

    // A burst of threads where a fruit comes off.
    for (const { taken, u, v: across } of point.won) {
      const ago = (now - taken) / 0.55
      if (ago < 0 || ago > 1) continue
      const [x, y] = on(u, across)
      g.globalAlpha = 1 - ago
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + u; const [r0, r1] = [size * (1.2 + 2.6 * ease(ago)), size * (1.7 + 3.2 * ease(ago))]; stitch(g, [[x + Math.cos(a) * r0, y + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + Math.sin(a) * r1]], i % 2 ? '#fff3cf' : GOLD, wide * 0.9, 99, 0) }
      g.globalAlpha = 1
    }
    if (r.flying) {
      const p = r.ball(now)
      const [x, y] = on(p.u, p.v)
      const big = long * 0.095 * (old ? clamp(now * 5) : 1)
      g.globalCompositeOperation = 'lighter'
      glow(g, x, y, big * 6, '#ffe9b0', 0.8)
      g.globalCompositeOperation = 'source-over'
      const pearl = sprite('pearl', 96, 96, (s) => {
        s.shadowColor = 'rgba(10, 0, 20, .7)'
        s.shadowBlur = 10
        s.shadowOffsetY = 5
        s.fillStyle = '#fffdf6'
        s.beginPath()
        s.arc(48, 48, 30, 0, 7)
        s.fill()
        // An edge, for when it waits in front of the sun.
        s.shadowColor = 'transparent'
        s.strokeStyle = '#8c3a3c'
        s.lineWidth = 3.5
        s.stroke()
      })
      g.drawImage(pearl, x - big * 1.6, y - big * 1.6, big * 3.2, big * 3.2)
    }

    // The reward: leaves whirl up along the way of this player’s paddle.
    for (const h of r.hits.filter((h, i) => h.side === 0 && i >= 2 && i % 4 < 2)) {
      const since = now - h.at + 0.2
      if (since < 0 || since > 2) continue
      const start = h.v * -0.2
      for (let i = 0; i < 26; i++) {
        const k = chance(i + h.at)
        const ago = since - k * 0.2
        if (ago < 0) continue
        const slow = 1 - Math.exp(-ago * 2.2)
        const [x, y] = on(0, lerp(start, h.v, k))
        const turn = i * 2.4 + ago * (chance(i + 50) - 0.3) * 6
        g.globalAlpha = clamp(ago * 9) * clamp((1.6 - ago) / 0.7)
        leafOf(g, x + slow * (tall ? 60 : 170) * chance(i + 9), y + (chance(i + 20) - 0.5) * slow * (tall ? 60 : 130) + ago * ago * 12, long * (0.12 + 0.1 * chance(i + 70)), turn, ['#e07a2b', '#b5332c', '#e8b13c', '#8c2740'][i % 4], 0.4 + 0.6 * Math.abs(Math.cos(turn * 0.8)))
      }
      g.globalAlpha = 1
    }
    const lit = (side: number) => (hit && hit.side === side ? Math.exp(-hit.ago * 5) : 0)
    bat(g, ...on(0, paddles[0]), long, '#6fc4ff', '#2f86b5', lit(0))
    bat(g, ...on(1, paddles[1]), long, '#ff8a5c', '#d4582c', lit(1))
  },
}

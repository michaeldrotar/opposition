import '../arrive'
import './pad'

import { Bot, LEVELS } from '../core/bots'
import { POWERUPS } from '../core/powerups'
import { FACE, HALF, Match, randoms, shoot, SHOTS, TICK, trace, W, type Ball, type MatchEvent, type ShotKind } from '../core/sim'
import './chaos'
import './holiday'
import { calm, film, moving, nearby } from './moving'
import './pictures'
import './weeks'

type Point = [number, number]
const $ = <T extends HTMLElement>(i: string) => document.getElementById(i) as T
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const COLOR: Record<ShotKind, string> = { set: '#e6ecff', curl: '#5cf0c6', cut: '#b995ff', comet: '#ffb65c', stall: '#ff86c6' }

/** The nebula behind both courts, painted once. */
const nebula = document.createElement('canvas')
nebula.width = 320
nebula.height = 192
{
  const r = randoms(77)
  const grid = [...Array(4096)].map(r)
  const noise = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = ease(0, 1, x - i), g = ease(0, 1, y - j)
    const at = (p: number, q: number) => grid[(p & 63) + (q & 63) * 64]
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
  }
  const cloud = (x: number, y: number) => { let v = 0; for (let k = 0, a = 0.5; k < 6; k++, a /= 2) { v += a * noise(x, y); x = x * 2 + 7; y = y * 2 + 3 } return v }
  const c = nebula.getContext('2d')!
  const im = c.createImageData(320, 192)
  for (let y = 0; y < 192; y++)
    for (let x = 0; x < 320; x++) {
      const u = x / 85, v = y / 85, t = x / 320
      const w = cloud(u + 2 * cloud(u, v), v + 2 * cloud(u + 9, v + 4))
      const k = ease(0.4, 0.85, w) * 0.75 + Math.exp(-(((w - 0.5) * 22) ** 2)) * 0.13
      im.data.set([7 + k * (20 + 90 * t) + 10 * t, 11 + k * (150 - 80 * t), 20 + k * (155 - 115 * t) - 6 * t, 255], (y * 320 + x) * 4)
    }
  c.putImageData(im, 0, 0)
}
const dust = ((r) => [...Array(90)].map(() => [r() * 2 - 1, (r() * 2 - 1) * W, r() * 1.1 + 0.3, r() * 0.6 + 0.2]))(randoms(5))

/** What never moves on a court, painted once for each size. Both courts are as large. */
const back = document.createElement('canvas')

/** A court on a canvas, in the units of the game. It only has a picture while it is `near` the screen. */
class Stage {
  g: CanvasRenderingContext2D
  k = 1
  d = 1
  near = false
  constructor(readonly cv: HTMLCanvasElement) {
    this.g = cv.getContext('2d')!
    this.size()
  }
  size() {
    const w = this.cv.clientWidth
    this.d = Math.min(2, devicePixelRatio || 1)
    this.cv.style.height = `${w * 0.64}px`
    this.cv.width = this.near ? w * this.d : 0
    this.cv.height = this.near ? w * 0.64 * this.d : 0
    this.k = (w * this.d) / 2.12
  }
  X(x: number) { return this.cv.width / 2 + x * this.k }
  Y(y: number) { return this.cv.height / 2 + y * this.k }
  court() {
    if (!this.near) return
    if (back.width !== this.cv.width) this.paint()
    const { g } = this
    g.globalCompositeOperation = 'copy'
    g.drawImage(back, 0, 0)
    g.globalCompositeOperation = 'lighter'
  }
  private paint() {
    back.width = this.cv.width
    back.height = this.cv.height
    const front = this.g
    const g = (this.g = back.getContext('2d')!)
    const { k, d } = this
    g.drawImage(nebula, this.X(-1), this.Y(-W), 2 * k, 2 * W * k)
    g.globalCompositeOperation = 'lighter'
    for (const [x, y, r, a] of dust) { g.fillStyle = `rgba(220,230,255,${a})`; g.beginPath(); g.arc(this.X(x), this.Y(y), r * d * 0.8, 0, 7); g.fill() }
    g.strokeStyle = '#86b4ee'
    g.lineWidth = 2 * d
    g.shadowColor = '#5c9cff'
    g.shadowBlur = 12 * d
    for (const y of [-W, W]) this.path([[-1, y], [1, y]])
    g.shadowBlur = 0
    g.globalAlpha = 0.55
    g.setLineDash([0.045 * k, 0.045 * k])
    this.path([[0, -W], [0, W]])
    this.g = front
  }
  path(p: Point[]) {
    this.g.beginPath()
    p.forEach(([x, y], i) => this.g[i ? 'lineTo' : 'moveTo'](this.X(x), this.Y(y)))
    this.g.stroke()
  }
  glow(x: number, y: number, r: number, c: string, a = 1) {
    const { g } = this
    const q = g.createRadialGradient(this.X(x), this.Y(y), 0, this.X(x), this.Y(y), r * this.k)
    q.addColorStop(0, c)
    q.addColorStop(0.25, `${c}77`)
    q.addColorStop(1, `${c}00`)
    g.globalAlpha = a
    g.fillStyle = q
    g.beginPath()
    g.arc(this.X(x), this.Y(y), r * this.k, 0, 7)
    g.fill()
    g.globalAlpha = 1
  }
  ball(x: number, y: number, c: string, a = 1) { this.glow(x, y, 0.088, c, a); this.glow(x, y, 0.027, '#ffffff', a) }
  paddle(x: number, y: number, c: string, dash: boolean, flash = 0) {
    const { g, k } = this
    g.shadowColor = dash ? '#ff9a3c' : c
    g.shadowBlur = (18 + 26 * flash) * this.d
    g.fillStyle = c
    g.beginPath()
    g.roundRect(this.X(x) - 0.011 * k, this.Y(y - HALF), 0.022 * k, 2 * HALF * k, 0.01 * k)
    g.fill()
    g.shadowBlur = 0
  }
  trail(p: Point[], c: string, bright = 1) {
    const { g } = this
    g.strokeStyle = c
    for (let i = 1; i < p.length; i++) {
      const a = i / p.length
      g.globalAlpha = a * a * 0.8 * bright
      g.lineWidth = 0.022 * a * this.k
      this.path([p[i - 1], p[i]])
    }
    g.globalAlpha = 1
  }
  dots(p: Point[], c: string) { this.g.fillStyle = c; for (let i = 4; i < p.length; i += 5) { this.g.beginPath(); this.g.arc(this.X(p[i][0]), this.Y(p[i][1]), 1.6 * this.d, 0, 7); this.g.fill() } }
  ring(x: number, y: number, c: string, r = 0.032) { const { g } = this; g.strokeStyle = c; g.lineWidth = 1.8 * this.d; g.beginPath(); g.arc(this.X(x), this.Y(y), r * this.k, 0, 7); g.stroke() }
  say(t: string, x: number, y: number, c: string, a = 1, align: CanvasTextAlign = 'center') {
    const { g } = this
    g.globalCompositeOperation = 'source-over'
    g.font = `500 ${Math.max(14 * this.d, 0.036 * this.k)}px 'Outfit Variable', sans-serif`
    g.textAlign = align
    g.globalAlpha = a
    g.lineWidth = 4 * this.d
    g.strokeStyle = '#04060d'
    g.strokeText(t, this.X(x), this.Y(y))
    g.fillStyle = c
    g.fillText(t, this.X(x), this.Y(y))
    g.globalAlpha = 1
    g.globalCompositeOperation = 'lighter'
  }
}

const reel = $<HTMLVideoElement>('reel')
let rolling = false
const roll = moving(reel.parentElement!, 'video', (go) => {
  rolling = go
  if (!go) reel.pause()
  // A phone that saves power plays it only when asked to.
  else void reel.play().catch(({ name }) => { if (name === 'NotAllowedError') roll(false) })
})
// A browser can also pause it by itself.
reel.onpause = () => { if (rolling && reel.paused) roll(false) }

// Two bots play a whole match, by the rules of the game. It starts with two of the best.
const pair = [LEVELS.length - 1, LEVELS.length - 1]
const show = new Stage($<HTMLCanvasElement>('match'))
let game: Match
let bots: Bot[]
const trails = new Map<Ball, Point[]>()
let says: { text: string; x: number; y: number; c: string; t: number }[] = []
const flash = [0, 0]
let on = false
let over = 0
function begin() {
  game = new Match(Math.floor(Math.random() * 1e9))
  bots = pair.map((l, i) => new Bot(LEVELS[l], i as 0 | 1, game.seed + i))
  over = 0
  says = []
  trails.clear()
  pair.forEach((l, i) => {
    $(`n${i}`).textContent = LEVELS[l].name
    $(`l${i}`).textContent = `${LEVELS[l].label} bot`
    $(`s${i}`).style.background = LEVELS[l].color
  })
  // Without motion, show a moment of play instead of the wait for the serve.
  if (calm.matches && !on) for (let i = 0; i < 60 * 6; i++) step()
}

function note(e: MatchEvent) {
  if (e.type === 'hit') {
    flash[e.who] = 1
    says.push({ text: SHOTS[e.kind].name, x: e.x * 0.84, y: e.y, c: COLOR[e.kind], t: 0 })
  } else if (e.type === 'mote') says.push({ text: POWERUPS[e.kind].name, x: 0, y: e.y, c: POWERUPS[e.kind].color, t: 0 })
  else if (e.type === 'point') says.push({ text: 'Point', x: Math.sign(e.x) * 0.7, y: e.y, c: '#ffffff', t: 0 })
  else if (e.type === 'over') over = 4
}
function step() {
  for (const s of says) s.t += TICK
  says = says.filter((s) => s.t < 1.3)
  flash[0] *= 0.92
  flash[1] *= 0.92
  if (over > 0) {
    if ((over -= TICK) > 0) return
    begin()
  }
  game.step(bots[0].think(game), bots[1].think(game))
  game.events.splice(0).forEach(note)
  for (const b of trails.keys()) if (!game.balls.includes(b)) trails.delete(b)
  for (const b of game.balls) {
    const t = trails.get(b) ?? []
    t.push([b.x, b.y])
    if (t.length > 34) t.shift()
    trails.set(b, t)
  }
}
/** The page is only laid out again for a new text. */
const put = (id: string, text: string) => { if ($(id).textContent !== text) $(id).textContent = text }
function drawMatch() {
  const { g } = show
  show.court()
  if (game.well) {
    const { y, left } = game.well
    const a = Math.min(1, left / 60)
    show.glow(0, y, 0.15, POWERUPS.well.color, a)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = a
    g.fillStyle = '#000'
    g.beginPath()
    g.arc(show.X(0), show.Y(y), 0.038 * show.k, 0, 7)
    g.fill()
    g.globalCompositeOperation = 'lighter'
    show.ring(0, y, POWERUPS.well.color, 0.04)
    g.globalAlpha = 1
  }
  for (const m of game.motes) {
    const c = POWERUPS[m.kind].color
    if (m.age > 0) show.glow(m.x, m.y, 0.1, c, 0.5)
    g.globalAlpha = m.age < 0 ? 0.25 : 1
    show.ring(m.x, m.y, c, 0.042)
    g.save()
    g.translate(show.X(m.x), show.Y(m.y))
    g.scale(0.0024 * show.k, 0.0024 * show.k)
    g.lineWidth = 1.8
    g.stroke(new Path2D(POWERUPS[m.kind].icon))
    g.restore()
    g.globalAlpha = 1
  }
  game.p.forEach((p, i) => show.paddle(i ? 0.985 : -0.985, p.y, LEVELS[pair[i]].color, p.dash > 0, flash[i]))
  for (const b of game.balls) {
    const past = b.x * b.dir
    const lit = game.p[b.dir > 0 ? 1 : 0].lantern > 0
    if (game.wait <= 0 && (lit || (b.dir < 0 && !(b.dark && past > 0)))) {
      const path: Point[] = []
      const l = trace(b, !lit, path, game.well)
      show.dots(path, lit ? 'rgba(255,230,153,.6)' : 'rgba(190,210,255,.35)')
      show.ring(b.dir * FACE, l.y, lit ? POWERUPS.lantern.color : 'rgba(190,210,255,.7)', 0.024)
    }
    const a = b.dark ? 1 - 0.75 * ease(0, 0.12, past) : 1
    show.trail(trails.get(b) ?? [], COLOR[b.kind], a)
    show.ball(b.x, b.y, COLOR[b.kind], a)
  }
  for (const s of says) show.say(s.text, clamp(s.x, -0.82, 0.82), clamp(s.y - 0.06 - s.t * 0.05, -0.52, 0.55), s.c, 1 - ease(0.8, 1.3, s.t))
  if (game.winner !== null) show.say(pair[0] === pair[1] ? `${game.winner ? 'Right' : 'Left'} wins` : `${LEVELS[pair[game.winner]].name} wins`, 0, 0, '#ffffff')
  put('score', game.score.join(' : '))
  const secs = Math.floor(game.tick * TICK)
  put('clock', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`)
  game.p.forEach((p, i) => {
    $(`s${i}`).style.width = `${p.stamina * 100}%`
    $(`s${i}`).style.opacity = p.tired ? '.4' : '1'
    $(`c${i}`).style.width = `${p.charge * 100}%`
  })
}
let acc = 0
const run = film((_, dt) => {
  for (acc += Math.min(0.05, dt); acc > TICK; acc -= TICK) step()
  drawMatch()
})
const play = moving($('match').parentElement!, 'match', (go) => run((on = go)))
/** The levels to choose from, the best at the top. */
for (const side of [0, 1]) {
  const list = $(`side${side}`)
  list.innerHTML = LEVELS.map((l, i) => `<button data-l="${i}" style="--c:${l.color}"><i></i><b>${l.label}</b></button>`).reverse().join('')
  const mark = () => { for (const b of list.children) b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.l) === pair[side])) }
  list.onclick = (e) => {
    const b = (e.target as Element).closest('button')
    if (!b) return
    pair[side] = Number(b.dataset.l)
    mark()
    if (!calm.matches) play(true)
    begin()
    drawMatch()
    // On a phone, the match can be off the screen by now.
    document.querySelector('.hud')!.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' })
  }
  mark()
}
begin()

// The shot board: pick a shot and see it fly, beside the line that it seems to follow.
const board = new Stage($<HTMLCanvasElement>('lab'))
const spot = $<HTMLInputElement>('spot')
const SAY: Record<ShotKind, string> = {
  set: 'Paddle still. True and steady.',
  curl: 'Moving with the ball. It bends.',
  cut: 'Moving against it. Backspin, so it floats.',
  comet: 'Boost with it. Fast, and it bends.',
  stall: 'Boost against it. Fast, stops dead, then goes.',
}
const WAY: Record<ShotKind, number> = { set: 0, curl: 1, comet: 1, cut: -1, stall: -1 }
let shot: ShotKind = 'curl'
let time = 0
let flying = false
/** Show the finished picture instead of a moment of it. */
let whole = calm.matches
const finish = () => { if (!flying) { whole = true; drawBoard() } }
$('pick').innerHTML = (Object.keys(SHOTS) as ShotKind[]).map((k) => `<button data-k="${k}" style="--c:${COLOR[k]}"><i></i><b>${SHOTS[k].name}</b><span>${SAY[k]}</span></button>`).join('')
const pick = (k: ShotKind) => {
  shot = k
  time = 0
  for (const b of $('pick').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.k === k))
}
$('pick').onclick = (e) => { const b = (e.target as Element).closest('button'); if (b) { pick(b.dataset.k as ShotKind); finish() } }
spot.oninput = () => { time = Math.min(time, 1.1); finish() }
pick('curl')

function drawBoard() {
  const LEAD = 1
  const { g } = board
  const off = Number(spot.value) / 100
  const m = WAY[shot]
  const c = COLOR[shot]
  const y0 = 0.08
  const at = y0 - off * (HALF + 0.022)
  const b = shoot(-FACE, y0, 1, off, shot, m)
  const real: Point[] = []
  const line: Point[] = []
  const lands = trace(b, false, real)
  const looks = trace(b, true, line)
  const t = whole ? LEAD + lands.t : time
  const boost = shot === 'comet' || shot === 'stall'
  const v = boost ? 2.3 : 0.46
  const y = t < LEAD ? at - m * v * Math.min(LEAD - t, boost ? 0.13 : 0.4) : at + m * v * 0.06 * ease(0, 0.3, t - LEAD)
  board.court()
  board.paddle(-0.985, y, '#b9d2ff', boost && Math.abs(t - LEAD) < 0.16, t > LEAD ? Math.exp(-(t - LEAD) * 4) : 0)
  if (t < LEAD) {
    const come = (q: number): Point => [-FACE + 0.9 * q, y0 - 0.3 * q]
    const q = LEAD - t
    const p: Point[] = []
    for (let i = 24; i >= 0; i--) p.push(come(Math.min(1, q + i * 0.016)))
    board.trail(p, COLOR.set)
    board.ball(...come(q), COLOR.set)
  } else {
    const n = Math.min(real.length - 1, Math.round((t - LEAD) * 60))
    const p = real.slice(0, n + 1)
    board.dots(line, 'rgba(200,215,255,.5)')
    board.ring(FACE, looks.y, 'rgba(200,215,255,.8)')
    g.globalAlpha = 0.55
    g.strokeStyle = c
    g.lineWidth = 2.5 * board.d
    board.path(p)
    g.globalAlpha = 1
    board.trail(p.slice(-30), c)
    board.ball(...p[n], c)
    if (n === real.length - 1) {
      const same = Math.abs(looks.y - lands.y) < 0.09
      board.ring(FACE, lands.y, c, 0.04)
      if (!same) board.say('Looks like here', FACE - 0.07, looks.y + 0.012, '#cfdaf7', 1, 'right')
      board.say(same ? 'Lands where it looked' : 'Lands here', FACE - 0.07, lands.y + (same ? -0.05 : 0.012), c, 1, 'right')
    }
  }
  if (t >= LEAD + lands.t + 1.6) time = 0
}

const fly = film((_, dt) => {
  time += Math.min(0.05, dt)
  drawBoard()
})
moving($('lab').parentElement!, 'shot', (go) => {
  fly((flying = go))
  if (go && whole) {
    whole = false
    time = 0
  }
})
const sizes = new ResizeObserver(() => { show.size(); board.size(); drawMatch(); drawBoard() })
for (const [stage, draw] of [[show, drawMatch], [board, drawBoard]] as const) {
  sizes.observe(stage.cv)
  nearby((near) => {
    stage.near = near
    stage.size()
    draw()
    if (!show.near && !board.near) back.width = back.height = 0
  }).observe(stage.cv)
}

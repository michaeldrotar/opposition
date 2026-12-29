import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, mix, near, Particles, scale, SPACE, TAU, Trail } from '../scenes/fx'
import type { Sound } from '../audio/sound'
import { eventOn, type Cosmetic } from '../core/calendar'
import { FACE, W, type Ball, type Match, type MatchEvent, type MoteKind, type Player, type ShotKind, type Star, SHOTS } from '../core/sim'
import { Fireworks } from './fireworks'
import { Skies } from './skies'
import { aurora, corona, sparks } from './wear'

export const YOU: RGB = [0.42, 0.66, 1]
const WHITE: RGB = [1, 1, 1]
const WALL: RGB = [0.34, 0.55, 0.95]
export const SHOT: Record<ShotKind, RGB> = { set: [0.8, 0.87, 1], curl: [0.12, 1, 0.6], cut: [0.5, 0.3, 1], comet: [1, 0.46, 0.08], stall: [1, 0.24, 0.55] }
const MOTE: Record<MoteKind, RGB> = { quicken: [0.3, 1, 0.75], split: [0.7, 0.45, 1], charge: [1, 0.62, 0.15], lantern: [1, 0.8, 0.35], well: [0.25, 0.48, 1], veil: [1, 0.3, 0.6] }
const METEOR: RGB = [1, 0.5, 0.14]
const TOLD: Record<MoteKind, string> = { quicken: 'Quicken · faster shots', split: 'Split · extra ball', charge: 'Charge · burst ready', lantern: 'Lantern · true paths', well: 'Well · gravity at midcourt', veil: 'Veil · dark past the net' }

/** Nebula inside the court, tinted by whoever stands at each end. uP[0]: colour, amount. uP[1]: portrait, only the balls give light, no walls. uP[2], uP[3]: the ends. uP[4] on: balls, with how brightly each shines. */
const NEBULA = `void main(){
  vec2 w = world(); if (uP[1].x > .5) w = vec2(-w.y, w.x);
  float in_ = smoothstep(.6,.58,abs(w.y)) * smoothstep(1.01,.985,abs(w.x));
  float n = fbm(vec2(w.x*2.2 - uT*.06, w.y*3.) + fbm(w*3. + uT*.05)*1.6);
  float band = pow(n, 4.2) * 1.9 + .012;
  vec3 tint = mix(uP[0].rgb, uP[3].rgb * .6, smoothstep(-.2, 1.1, w.x));
  vec3 c = tint * (band + pow(abs(w.y)/.6, 6.) * .14 * (1. - uP[1].z)) * uP[0].a * in_;
  c += uP[2].rgb * uP[2].a * exp(-pow((w.x + 1.) * 2.4, 2.)) * in_ * .16;
  c += uP[3].rgb * uP[3].a * exp(-pow((w.x - 1.) * 2.4, 2.)) * in_ * .16;
  if (uP[1].y > .5) {
    float light = 0.;
    for (int i = 4; i < 8; i++) { vec2 d = w - uP[i].xy; light += uP[i].z * exp(-dot(d, d) * 11.); }
    c *= min(light, 1.2) * 2.2;
  }
  o = vec4(c, 0.);
}`

/** Draws a match and plays its sounds. It only reads the match, so a replay looks exactly like the game did. */
export class Court {
  tall = false
  /** Show where balls coming at the player look as if they will land. */
  marker = true
  /** Where the pointer is, if it is what steers. */
  cursor: number | null = null
  /** The colour of each paddle and of what it does. `dress` sets them. */
  you: RGB = YOU
  foe: RGB = [1, 0.7, 0.32]
  /** A ranked match: show which paddle is the player's own without relying on colours. */
  private marked = false
  /** What the player has earned at events and turned on. */
  wears: Partial<Record<Cosmetic, boolean>> = {}
  private fireworks = new Fireworks()
  private skies = new Skies()
  private dust = new Particles(700)
  private trails = new Map<number, Trail>()
  /** What is left of trails that went out of the court. */
  private ends: { trail: Trail; c: RGB }[] = []
  private ripples: { x: number; side: number; t: number }[] = []
  private says: { text: string; x: number; y: number; c: RGB; t: number; size: number }[] = []
  private flash = [0, 0]
  private cheer = [0, 0]
  private heat = 0.1

  constructor(private sound: Sound) {}

  /** What the paddles look like in the next match. */
  dress(you: RGB, foe: RGB, marked = false) {
    this.you = you
    this.foe = foe
    this.marked = marked
  }

  X(x: number, y: number) { return this.tall ? y : x }
  Y(x: number, y: number) { return this.tall ? -x : y }
  /** Across the court, from a point on the screen. */
  across(g: Gfx, px: number, py: number) {
    const p = g.toWorld(px, py)
    return this.tall ? p.x : p.y
  }

  clear() {
    this.trails.clear()
    this.ends = []
    this.says = []
    this.dust.list = []
    this.fireworks.clear()
    this.skies.clear()
  }

  private say(text: string, x: number, y: number, c: RGB, size = 16) {
    this.says.push({ text, x: clamp(x, -0.8, 0.8), y: clamp(y, -0.5, 0.5), c, t: 0, size })
  }

  /** React to what happened in the last ticks. */
  hear(m: Match, events: MatchEvent[], quiet = false) {
    const s = this.sound
    const midnight = eventOn()?.id === 'midnight'
    for (const e of events) {
      if (e.type === 'serve' || e.type === 'over') continue
      const x = 'x' in e ? e.x : e.who ? FACE : -FACE
      const wx = this.X(x, e.y)
      const wy = this.Y(x, e.y)
      const pan = (this.tall ? e.y : x) * 0.7
      if (e.type === 'hit') {
        const c = e.kind === 'set' ? (e.who ? this.foe : this.you) : SHOT[e.kind]
        const strong = e.kind === 'comet' || e.kind === 'stall'
        const away = (this.tall ? -Math.PI / 2 : 0) + (e.who ? Math.PI : 0)
        this.dust.burst(wx, wy, strong ? 46 : 16, strong ? 0.9 : 0.5, 0.004, c, 0.9, away - 1.1, 2.2)
        this.flash[e.who] = strong ? 1.8 : 1
        this.say(SHOTS[e.kind].name, x * 0.84, e.y - 0.05, mix(SHOT[e.kind], WHITE, 0.25), strong ? 22 : 16)
        if (midnight) this.fireworks.hit(x, e.y, e.rally)
        if (quiet) continue
        if (midnight) this.fireworks.boom(s, e.rally, pan)
        // A round number that both have reached.
        if (m.terms.together && e.rally % 25 === 0) s.chime(5, 5, 0.4)
        s.reply(e.who === 0, Math.min(4, Math.floor(e.rally / 6)), { vol: e.who ? 0.32 : 0.5, pan })
        if (strong) {
          s.thud(0.35)
          s.note(e.kind === 'comet' ? 9 : 6, { vol: 0.3, pan, dur: 0.9, type: 'triangle' })
        }
      } else if (e.type === 'wall') {
        this.ripples.push({ x: e.x, side: Math.sign(e.y), t: 0 })
        if (!quiet) s.note(-3, { vol: 0.16, pan, dur: 0.7 })
      } else if (e.type === 'mote') {
        this.dust.burst(wx, wy, 34, 0.7, 0.005, MOTE[e.kind], 1.1)
        this.say(e.kind === 'charge' && !m.terms.refill ? 'Charge · stamina full' : TOLD[e.kind], e.x, e.y - 0.08, MOTE[e.kind])
        if (!quiet) s.chime(7, 3, 0.35)
      } else if (e.type === 'burst') {
        this.dust.burst(wx, wy, 18, 0.35, 0.004, [1, 0.55, 0.15], 0.6)
        if (!quiet) s.note(-5, { vol: 0.3, dur: 0.5, type: 'triangle' })
      } else if (m.terms.together) {
        this.dust.burst(this.X(Math.sign(e.x), e.y), this.Y(Math.sign(e.x), e.y), 60, 1.1, 0.005, WHITE, 1.2)
        if (!quiet) s.thud(0.3)
      } else {
        this.cheer[e.who] = 1
        this.dust.burst(this.X(Math.sign(e.x), e.y), this.Y(Math.sign(e.x), e.y), 60, 1.1, 0.005, e.who ? this.foe : this.you, 1.2)
        if (this.wears.firework && !e.who) this.celebrate(e.x, e.y)
        if (!quiet) e.who ? s.thud(0.3) : s.chime(5, 3, 0.35)
      }
    }
    s.heat = quiet ? 0.2 : 0.3 + 0.6 * clamp(m.rally / 14)
  }

  celebrate(x = 1, y = 0) { this.fireworks.score(x, y, this.you) }

  update(m: Match, k: number, dt: number) {
    this.dust.update(dt)
    this.fireworks.update(dt)
    this.skies.update(m, dt)
    for (const r of this.ripples) r.t += dt
    this.ripples = this.ripples.filter((r) => r.t < 1.2)
    for (const s of this.says) s.t += dt
    this.says = this.says.filter((s) => s.t < 1.1)
    for (const i of [0, 1]) {
      this.flash[i] = near(this.flash[i], 0, 4, dt)
      this.cheer[i] = near(this.cheer[i], 0, 1.5, dt)
    }
    this.heat = near(this.heat, 0.16 + 0.75 * clamp(m.rally / 16), 1.2, dt)
    for (const id of this.trails.keys()) if (!m.balls.some((b) => b.id === id)) this.trails.delete(id)
    if (!dt) return
    for (const { trail } of this.ends) trail.pts.shift()
    this.ends = this.ends.filter(({ trail }) => trail.pts.length)
    if (m.wait > 0) return
    for (const b of m.balls) {
      const x = b.px + (b.x - b.px) * k
      const y = b.py + (b.y - b.py) * k
      let t = this.trails.get(b.id)
      const last = t?.pts.at(-1)
      // It came in on the other side.
      if (t && last && m.terms.open && Math.abs((this.tall ? last.x : last.y) - y) > W) {
        this.ends.push({ trail: t, c: b.loose ? METEOR : SHOT[b.kind] })
        t = undefined
      }
      if (!t) this.trails.set(b.id, (t = new Trail(26)))
      t.push(this.X(x, y), this.Y(x, y))
    }
  }

  /** A star that gives no light, only bends what passes. */
  private star(g: Gfx, { x, y }: Star, c: RGB, a: number) {
    const [u, v] = [this.X(x, y), this.Y(x, y)]
    // The halo first, so that the star itself stays dark.
    g.ring(u, v, 0.04, 0.003, c, a, 0.14, 0.7)
    g.disc(u, v, 0.038, [0, 0, 0], a, 0, 0, 1)
    // Light on its way in.
    for (const n of [0, 1, 2]) {
      const q = 1 - ((g.t * 0.5 + n / 3) % 1)
      g.arc(u, v, 0.045 + 0.1 * q, 0.0014, g.t * 1.5 + n * 2.1, 2.4, c, a * 0.7 * (1 - q))
    }
  }

  /** `k` is how far between the last two ticks to draw. */
  draw(g: Gfx, m: Match, k: number, dim = 1) {
    const X = (x: number, y: number) => this.X(x, y)
    const Y = (x: number, y: number) => this.Y(x, y)
    const f = g.free
    this.tall = f.bottom - f.top > (f.right - f.left) * 0.95
    if (this.tall) g.fit(0.66, 1.14)
    else g.fit(1.14, 0.66)
    g.bloom = 0.6
    g.shade(SPACE, [[0.08, 0.144, 0.32, 0.5 * dim], [0.6]])
    g.alpha = dim
    const { night, open } = m.terms
    const lit = m.p[0].lantern > 0
    /** How much can be seen of a ball. Only the player it flies to can't see a veiled one at all. */
    const shown = (b: Ball) => (!lit && m.hides(b) ? 0 : b.dark ? 1 - (this.marker && b.dir < 0 && !lit ? 1 : 0.7) * ease(clamp(((b.x - m.net) * b.dir) / 0.12)) : 1)
    const lamps = night ? m.balls.map((b) => ({ x: b.px + (b.x - b.px) * k, y: b.py + (b.y - b.py) * k, a: shown(b) * (b.loose ? 0.4 : 1) })) : []
    /** How much light falls on a spot. */
    const light = (x: number, y: number) => (night ? clamp(lamps.reduce((sum, l) => sum + l.a * Math.exp(-((x - l.x) ** 2 + (y - l.y) ** 2) * 11), 0)) : 1)
    g.shade(NEBULA, [[0.08, 0.62, 0.62, (0.35 + this.heat) * dim], [this.tall ? 1 : 0, night ? 1 : 0, open ? 1 : 0], [...this.you, (0.25 + this.flash[0]) * dim], [...this.foe, (0.25 + this.flash[1]) * dim], ...lamps.slice(0, 4).map((l) => [l.x, l.y, l.a])])
    // Not at night, when only the ball gives light.
    if (!night) this.fireworks.draw(g, X, Y)
    this.skies.snow(g, X, Y)

    const N = 56
    for (const s of [-1, 1])
      for (let i = 0, px = 0, py = 0; i <= N; i++) {
        const x = -1 + (2 * i) / N
        let lift = 0
        for (const r of this.ripples) if (r.side === s) lift += Math.exp(-r.t * 3.5) * Math.exp(-((Math.abs(x - r.x) - r.t * 0.7) ** 2) * 90)
        const y = s * (W + lift * 0.022)
        const wx = X(x, y)
        const wy = Y(x, y)
        if (open) { if (i % 2) g.line(px, py, wx, wy, 0.0012, WALL, 0.22 * light(x, y)) }
        else if (i) g.strip(px, py, wx, wy, 0.002 + lift * 0.002, WALL, (0.8 + lift * 2) * light(x, y), 0.035, 0.3 + lift)
        px = wx
        py = wy
      }
    const { together } = m.terms
    // The hits of a shared rally stand on the line between the two, which leaves room for them, or beside it on a tall court.
    for (let i = together && !this.tall ? 3 : 0; i < 15; i++) {
      const y = -W + ((i + 0.5) * 2 * W) / 15
      g.line(X(m.net, y - 0.016), Y(m.net, y - 0.016), X(m.net, y + 0.016), Y(m.net, y + 0.016), 0.0025, WALL, 0.45 * light(m.net, y))
    }
    // Dust shows which way everything falls.
    if (m.sky.fall) for (let i = 0; i < 44; i++) {
      const x = ((i * 0.618034) % 1) * 1.9 - 0.95
      const q = (i * 0.381966 + g.t * (0.05 + (i % 5) * 0.012)) % 1
      const y = q * q * 1.16 - 0.58
      g.line(X(x, y), Y(x, y), X(x, y + 0.012 + q * 0.03), Y(x, y + 0.012 + q * 0.03), 0.0012, WALL, 0.5 * Math.sin(q * Math.PI))
    }
    const big = this.tall ? 44 : 44 * clamp((f.right - f.left) / 700, 0.6)
    if (together) {
      const c = Math.max(...this.flash) * 0.5
      const [x, y] = this.tall ? [-W + 0.05, 0.08] : [0, -W + 0.12]
      g.text(`${m.rally}`, x, y, big * (1.1 + 0.15 * c), mix(WALL, WHITE, 0.3 + c), 0.75 + 0.25 * c, this.tall ? 'left' : 'center', 200)
    } else for (const i of [0, 1]) {
      const side = i ? 0.13 : -0.13
      const c = this.cheer[i]
      const [x, y] = this.tall ? [-W + 0.1, -side * 0.75] : [side, -W + 0.12]
      g.text(`${m.score[i]}`, x, y, big * (1 + 0.3 * c), mix(WALL, i ? this.foe : [1, 0.95, 0.75], c), 0.6 + 0.4 * c, 'center', 200)
    }

    for (const star of m.sky.stars) this.star(g, star, MOTE.charge, light(star.x, star.y))
    if (m.well) this.star(g, m.well, MOTE.well, ease(clamp(m.well.left / 60)) * Math.max(0.35, light(m.well.x, m.well.y)))
    if (m.terms.time < Infinity) {
      const s = Math.ceil(m.left)
      const text = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : m.score[0] === m.score[1] ? 'Next point wins' : 'Last rally'
      const [x, y] = this.tall ? [W - 0.1, 0.05] : [0.03, W - 0.05]
      g.text(text, x, y, big * (s ? 0.5 : 0.36), s > 10 ? WALL : [1, 0.62, 0.3], 0.85, !this.tall ? 'left' : s ? 'center' : 'right', 500)
    }

    for (const o of m.motes) {
      const early = o.age < 0
      const a = (early ? 0.22 : ease(clamp(o.age * 3)) * clamp((14 - o.age) / 2) * 0.78 + 0.22 * clamp((14 - o.age) / 2)) * light(o.x, o.y)
      const c = MOTE[o.kind]
      const x = X(o.x, o.y)
      const y = Y(o.x, o.y) + Math.sin(g.t * 1.3 + o.y * 9) * 0.004
      g.ring(x, y, 0.042 + 0.003 * Math.sin(g.t * 2.4), 0.0022, c, a, early ? 0 : 0.05, 0.5)
      if (o.kind === 'quicken') for (const d of [-0.012, 0.008]) { g.line(x + d - 0.006, y - 0.014, x + d + 0.008, y, 0.0024, c, a); g.line(x + d + 0.008, y, x + d - 0.006, y + 0.014, 0.0024, c, a) }
      if (o.kind === 'split') for (const d of [-1, 1]) g.disc(x + d * 0.013, y, 0.008, c, a, 0.03)
      if (o.kind === 'charge') g.poly(x, y, 0.018, 4, g.t * 0.8, scale(c, 1.4), a, 0, 0.04)
      if (o.kind === 'lantern') {
        g.disc(x, y, 0.007, c, a, 0.04)
        for (let i = 0; i < 4; i++) { const [u, v] = [Math.cos((i * TAU) / 4), Math.sin((i * TAU) / 4)]; g.line(x + u * 0.014, y + v * 0.014, x + u * 0.021, y + v * 0.021, 0.002, c, a) }
      }
      if (o.kind === 'well') {
        g.disc(x, y, 0.006, c, a, 0.03)
        for (const from of [0, Math.PI]) g.arc(x, y, 0.019, 0.002, from + g.t, TAU / 4, c, a)
      }
      if (o.kind === 'veil') {
        g.arc(x - 0.002, y, 0.016, 0.002, TAU / 6, (TAU * 2) / 3, c, a)
        g.arc(x + 0.0129, y, 0.0155, 0.002, 2.035, 2.213, c, a)
      }
    }

    // Where a ball looks as if it will land. Spin and a Well are what make this wrong, and it corrects itself only as the ball comes in. A lantern shows where it really will.
    // In a ranked match it is always blue, because some stars look like a lantern.
    const guide = lit ? MOTE.lantern : this.marked ? YOU : this.you
    if (this.marker && (m.terms.guide || lit) && m.wait <= 0)
      for (const b of m.balls) {
        if (b.dir > 0 || (!lit && (m.hides(b) || (b.dark && b.x < m.net)))) continue
        const path: [number, number][] = []
        const l = m.trace(b, !lit, path)
        // Whoever has no time for a meteor can leave it.
        if (b.loose) {
          g.ring(X(-FACE, l.y), Y(-FACE, l.y), 0.016, 0.0014, METEOR, 0.6)
          continue
        }
        path.forEach(([x, y], i) => { if (i % 5 === 4) g.disc(X(x, y), Y(x, y), 0.0024, guide, 0.14 + 0.36 * (i / path.length)) })
        g.ring(X(-FACE, l.y), Y(-FACE, l.y), 0.026, 0.0016, guide, 0.75)
      }

    for (const b of m.balls) {
      const x = b.px + (b.x - b.px) * k
      const y = b.py + (b.y - b.py) * k
      const c = b.loose ? METEOR : SHOT[b.kind]
      if (m.wait > 0) {
        g.ring(X(x, y), Y(x, y), 0.02 + 0.07 * clamp(m.wait), 0.0016, WALL, 0.8 * (1 - clamp(m.wait)))
        // Which way it is about to go.
        for (let i = 1; i <= 3; i++) g.disc(X(b.dir * (0.03 + i * 0.03), 0), Y(b.dir * (0.03 + i * 0.03), 0), 0.004, WALL, 0.7 - i * 0.15)
      }
      const a = shown(b)
      const strong = b.kind === 'comet' || b.kind === 'stall'
      const grown = Math.max(0, b.r)
      const trail = this.trails.get(b.id)
      // The moon itself hides what is behind it of a trail.
      const seen = m.hides(b) ? 1 : a
      // The player's own shots.
      if (trail && b.dir > 0 && !b.loose && m.rally) {
        if (this.wears.aurora) aurora(g, trail.pts, this.tall, seen)
        if (this.wears.meteor) sparks(g, trail.pts, 0.0135 + b.r, seen, a)
      }
      trail?.draw(g, ((strong ? 0.015 : 0.011) + b.r * 0.8) * (m.terms.perseids && b.loose ? 1.5 : 1), c, ((strong ? 0.9 : 0.6) * seen) / (1 + grown * 12))
      // Out on one side, it is already coming in on the other.
      const edge = W - 0.03 - grown
      const ys = open && Math.abs(y) > edge ? [y, y - Math.sign(y) * 2 * W] : [y]
      for (const v of ys) {
        g.disc(X(x, v), Y(x, v), 0.0135 + b.r, scale(mix(c, WHITE, b.loose ? 0.2 : 0.55), 1.5 / (1 + grown * 14)), a, strong ? 0.15 : 0.1, 0.5, grown ? 1 : 0)
        if (grown) g.ring(X(x, v), Y(x, v), 0.0125 + b.r, 0.002, mix(c, WHITE, 0.4), a)
      }
    }
    for (const { trail, c } of this.ends) trail.draw(g, 0.011, c, 0.6)
    if (m.moon) this.skies.moon(g, X(m.moon.x, m.moon.y), Y(m.moon.x, m.moon.y), lit)

    if (this.wears.corona) corona(g, X, Y, m.p[0].py + (m.p[0].y - m.p[0].py) * k, m.half, this.you)
    m.p.forEach((p, i) => {
      // This player can always feel where their own paddle is.
      g.alpha = dim * Math.max(light(i ? FACE : -FACE, p.y), i ? 0 : 0.3)
      this.paddle(g, p, i, k, m)
    })
    g.alpha = dim
    if (this.marked) this.mark(g, m, k)
    if (this.cursor !== null) {
      const t = clamp(this.cursor, -W, W)
      g.line(X(-FACE - 0.05, t - 0.012), Y(-FACE - 0.05, t - 0.012), X(-FACE - 0.05, t + 0.012), Y(-FACE - 0.05, t + 0.012), 0.002, this.you, 0.7)
    }
    this.dust.draw(g)
    for (const s of this.says) g.text(s.text, X(s.x, s.y), Y(s.x, s.y) - s.t * 0.05, s.size, s.c, 1 - ease(clamp((s.t - 0.6) / 0.5)), 'center', 500)
    g.alpha = 1
  }

  /** A white line behind the player's own paddle, and before every serve the word. */
  private mark(g: Gfx, m: Match, k: number) {
    const [p] = m.p
    const y = p.py + (p.y - p.py) * k
    const { half } = m.terms
    const u = -FACE - 0.062
    g.line(this.X(u, y - half), this.Y(u, y - half), this.X(u, y + half), this.Y(u, y + half), 0.0022, WHITE, 0.95)
    if (m.wait > 0) g.text('You', this.X(-0.84, y), this.Y(-0.84, y), 18, WHITE, 1, 'center', 500)
  }

  /** Lit from within by the stamina it has left, with its burst in a small ring behind it. */
  private paddle(g: Gfx, p: Player, i: number, k: number, { half, terms: { refill } }: Match) {
    const u = (i ? 1 : -1) * (FACE + 0.018)
    const y = p.py + (p.y - p.py) * k
    const c = i ? this.foe : this.you
    const flash = this.flash[i]
    const body = p.tired ? ([0.7, 0.16, 0.12] as RGB) : c
    const a = p.tired ? 0.55 + 0.25 * Math.sin(g.t * 5) : 1
    const bar = (v: number, half: number, r: number, c: RGB, a: number, glow: number, gs: number) => g.line(this.X(u, v - half), this.Y(u, v - half), this.X(u, v + half), this.Y(u, v + half), r, c, a, glow, gs)
    if (p.dash > 0) for (const n of [1, 2, 3]) bar(y - p.lean * n * 0.05, half, 0.01, [1, 0.5, 0.12], 0.3 / n, 0.05, 0.4)
    const len = half - 0.0125
    bar(y, len, 0.0125, scale(body, 0.34), 1, 0.05 + flash * 0.08, (0.3 + flash) * a)
    if (p.stamina > 0.02) bar(y, len * p.stamina, 0.0075, scale(mix(p.hot > 0 ? [1, 0.6, 0.2] : body, WHITE, 0.35 + flash * 0.3), 1.1 + flash), a, 0.05, 0.5)
    if (!refill) return
    const x = this.X(u * 1.075, y)
    const z = this.Y(u * 1.075, y)
    const ready = p.charge >= 1
    g.ring(x, z, 0.018, 0.0014, [1, 0.6, 0.2], 0.25)
    g.arc(x, z, 0.018, 0.003, -Math.PI / 2, TAU * p.charge, [1, 0.6, 0.2], ready ? 1 : 0.6, ready ? 0.03 : 0)
    if (ready) g.disc(x, z, 0.0075 + 0.001 * Math.sin(g.t * 4), [1.6, 0.95, 0.35], 1, 0.03)
  }
}

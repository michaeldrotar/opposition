import type { Gfx, RGB } from '../gfx/gfx'
import { clamp, ease, light, mix, near, Particles, scale, STARS, TAU, Trail } from '../scenes/fx'
import type { Sound } from '../audio/sound'
import { FACE, lightOn, SUN, W, type Ball, type Match, type MatchEvent, type Player, type ShotKind, type Star, type Terms, SHOTS, TICK } from '../core/sim'
import { gapOf } from '../core/pair'
import { BOW, END } from '../core/moonbow'
import { KINDS, POWERUPS, type MoteKind } from '../core/powerups'
import { BIG } from '../core/snowball'
import type { Cosmetic } from '../core/holidays'
import { Fireworks } from './fireworks'
import { Harvest, LADEN, Leaves, WHEAT } from './harvest'
import { Hazards } from './hazards'
import { Bounces, laneOf, Moonbow, ridden } from './moonbow'
import { Skies } from './skies'
import { Snowball } from './snowball'
import { apart, bond, farewell, GOLD, harmony, ROSE, Roses, tint } from './valentines'
import { Starlings } from './starlings'
import { aurora, corona, sparks } from './wear'

export const YOU: RGB = [0.42, 0.66, 1]
const WHITE: RGB = [1, 1, 1]
const WALL: RGB = [0.34, 0.55, 0.95]
const SHOT: Record<ShotKind, RGB> = { set: [0.8, 0.87, 1], curl: [0.12, 1, 0.6], cut: [0.5, 0.3, 1], comet: [1, 0.46, 0.08], stall: [1, 0.24, 0.55] }
const MOTE = Object.fromEntries(KINDS.map((kind) => [kind, light(POWERUPS[kind].color)])) as Record<MoteKind, RGB>
const METEOR: RGB = [1, 0.5, 0.14]

/** Nebula inside the court, tinted by whoever stands at each end. uP[0]: colour, amount. uP[1]: portrait, how much only what is in uP[5] on gives light, no walls, and how many of those there are. uP[2], uP[3]: the ends. uP[4].x: how bright the faint clouds behind it are. uP[5] on: balls and fireworks, with how brightly each shines and how fast that fades with distance. */
const NEBULA = `void main(){
  vec2 w = world(); if (uP[1].x > .5) w = vec2(-w.y, w.x);
  float in_ = smoothstep(.6,.58,abs(w.y)) * smoothstep(1.01,.985,abs(w.x));
  float n = fbm(vec2(w.x*2.2 - uT*.06, w.y*3.) + fbm(w*3. + uT*.05)*1.6);
  float band = pow(n, 4.2) * 1.9 + .012;
  vec3 tint = mix(uP[0].rgb, uP[3].rgb * .6, smoothstep(-.2, 1.1, w.x));
  vec3 c = tint * (band + pow(abs(w.y)/.6, 6.) * .14 * (1. - uP[1].z)) * uP[0].a * in_;
  c += uP[2].rgb * uP[2].a * exp(-pow((w.x + 1.) * 2.4, 2.)) * in_ * .16;
  c += uP[3].rgb * uP[3].a * exp(-pow((w.x - 1.) * 2.4, 2.)) * in_ * .16;
  if (uP[1].y > .01) {
    float light = 0.;
    for (int i = 5; i < 5 + int(uP[1].w); i++) { vec2 d = w - uP[i].xy; light += uP[i].z * exp(-dot(d, d) * uP[i].w); }
    c *= mix(1., min(light, 1.2) * 2.2, uP[1].y);
  }
  vec2 q = vec2(uv.x * uRes.x, (1.-uv.y) * uRes.y) / 520.;
  float far = fbm(q*1.3 + uT*.004);
  c += vec3(.04,.072,.16) * uP[4].x * pow(far * fbm(q*2.1 - uT*.003 + far*1.5), 1.6);
  o = vec4(c, 1.);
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
  /** What the player has earned on holidays and turned on. */
  wears: Partial<Record<Cosmetic, boolean>> = {}
  private fireworks = new Fireworks()
  private skies = new Skies()
  private snowball = new Snowball()
  private hazards = new Hazards()
  private roses = new Roses()
  private harvest = new Harvest()
  private leaves = new Leaves()
  private starlings = new Starlings()
  private moonbow = new Moonbow()
  private bounces = new Bounces()
  /** How dark it has become, from 0 to 1. Chaos can turn the light off and on between two points. */
  private dusk: number | null = null
  private dust = new Particles(700)
  private trails = new Map<number, Trail>()
  /** What is left of trails that went out of the court. */
  private ends: { trail: Trail; c: RGB }[] = []
  private ripples: { x: number; side: number; t: number }[] = []
  private says: { text: string; x: number; y: number; c: RGB; t: number; size: number }[] = []
  private flash = [0, 0]
  private cheer = [0, 0]
  private heat = 0.1
  /** Ticks since the match ended, so that its last fireworks still fade. */
  private late = 0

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
    this.snowball.clear()
    this.hazards.clear()
    this.roses.clear()
    this.harvest.clear()
    this.leaves.clear()
    this.starlings.clear()
    this.moonbow.clear()
    this.bounces.clear()
    this.dusk = null
  }

  private say(text: string, x: number, y: number, c: RGB, size = 16) {
    this.says.push({ text, x: clamp(x, -0.8, 0.8), y: clamp(y, -0.5, 0.5), c, t: 0, size })
  }

  /** No words in front of the moon: they stand below the sun instead. */
  private beside(m: Match, x: number, y: number): [number, number] { return !m.moon ? [x, y] : this.tall ? [-SUN - 0.13, 0] : [0, SUN + 0.13] }

  /** React to what happened in the last ticks. */
  hear(m: Match, events: MatchEvent[], quiet = false) {
    const s = this.sound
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
        if (e.shed) this.snowball.burst(wx, wy, e.shed / BIG, away, quiet ? null : s, pan)
        if (this.wears.rose && !e.who) this.roses.open(e.x * 0.97, e.y)
        if (quiet) continue
        if (m.terms.snow && !e.shed) this.snowball.crunch(s, m.balls.at(-1), pan)
        if (m.terms.pair && m.balls.some((b) => b.turn !== undefined)) harmony(s, pan)
        if (m.terms.fireworks) this.fireworks.boom(s, e.rally, pan)
        s.reply(e.who === 0, Math.min(4, Math.floor(e.rally / 6)), { vol: e.who ? 0.32 : 0.5, pan })
        if (strong) {
          s.thud(0.35)
          s.note(e.kind === 'comet' ? 9 : 6, { vol: 0.3, pan, dur: 0.9, type: 'triangle' })
        }
      } else if (e.type === 'wall') {
        this.ripples.push({ x: e.x, side: Math.sign(e.y), t: 0 })
        if (this.wears.rainbow && m.rally && m.balls.some((b) => b.dir > 0 && !b.loose && Math.abs(b.x - e.x) < 0.08)) this.bounces.add(e.x, e.y)
        if (!quiet) s.note(-3, { vol: 0.16, pan, dur: 0.7 })
        if (!quiet && m.terms.snow) this.snowball.crunch(s, m.balls[0], pan, 0.2)
      } else if (e.type === 'mote') {
        this.dust.burst(wx, wy, 34, 0.7, 0.005, MOTE[e.kind], 1.1)
        if (m.hides(e)) this.skies.flare(e.x, e.y, MOTE[e.kind])
        const { name } = POWERUPS[e.kind]
        const told = (m.balls.some((b) => b.load) && LADEN[e.kind]) || POWERUPS[e.kind].told
        this.say(`${name} · ${e.kind === 'charge' && !m.terms.boosts ? 'stamina full' : told}`, ...this.beside(m, e.x, e.y - 0.08), MOTE[e.kind])
        if (!quiet) s.chime(7, 3, 0.35)
      } else if (e.type === 'gather') {
        this.dust.burst(wx, wy, 26, 0.5, 0.004, WHEAT, 0.8)
        if (!quiet) s.chime(4 + e.load * 2, 2, 0.28)
      } else if (e.type === 'ride') {
        const c = laneOf(e.lane)
        this.moonbow.board(e.x, e.lane)
        this.dust.burst(wx, wy, 26, 0.5, 0.004, c, 0.9)
        if (e.back) this.say('Sent back', e.x, e.y - 0.13, mix(c, WHITE, 0.4), 20)
        if (!quiet) for (let i = 0; i < 5; i++) s.note(e.back ? 9 - i * 2 : 3 + i * 2, { vol: 0.16, pan: pan * (1 - i / 2), dur: 0.35, delay: i * 0.065, type: 'triangle' })
      } else if (e.type === 'boost') {
        this.dust.burst(wx, wy, 18, 0.35, 0.004, [1, 0.55, 0.15], 0.6)
        if (!quiet) s.note(-5, { vol: 0.3, dur: 0.5, type: 'triangle' })
      } else if (e.type === 'part') {
        for (const c of [ROSE, GOLD]) this.dust.burst(wx, wy, 16, 0.6, 0.004, c, 0.9)
        if (!quiet) farewell(s, pan)
      } else if (e.type === 'shield') {
        const c = e.who ? this.foe : this.you
        this.hazards.shatter(Math.sign(e.x), e.y, c)
        this.dust.burst(wx, wy, 40, 0.8, 0.004, c, 0.9)
        this.say('Shield', x * 0.8, e.y - 0.05, mix(c, WHITE, 0.3), 20)
        if (!quiet) {
          s.thud(0.25)
          s.chime(3, 2, 0.3)
        }
      } else if (e.type === 'egg') {
        this.starlings.hear(e, (x, y) => this.X(x, y), (x, y) => this.Y(x, y), quiet ? null : s, pan)
        if (e.open) this.say('Starling · longer paddle', e.x, e.y - 0.1, mix(e.who ? this.foe : this.you, WHITE, 0.4))
      } else {
        this.cheer[e.who] = 1
        this.harvest.win(m, e.who)
        if (e.worth > 1) this.say(`+${e.worth}`, e.who ? 0.3 : -0.3, -W + 0.12, WHEAT, 34)
        this.dust.burst(this.X(Math.sign(e.x), e.y), this.Y(Math.sign(e.x), e.y), 60, 1.1, 0.005, e.who ? this.foe : this.you, 1.2)
        if (this.wears.firework && !e.who) this.celebrate(e.x, e.y)
        if (!e.who) this.starlings.dance()
        if (!quiet) e.who ? s.thud(0.3) : s.chime(5, 3, 0.35)
      }
    }
    s.heat = quiet ? 0.2 : 0.3 + 0.6 * clamp(m.rally / 14)
  }

  celebrate(x = 1, y = 0) { this.fireworks.score(x, y, this.you) }

  update(m: Match, k: number, dt: number) {
    this.dust.update(dt)
    this.fireworks.update(dt)
    this.late = m.winner === null ? 0 : this.late + dt / TICK
    this.skies.update(m, dt)
    this.snowball.update(m, (x, y) => this.X(x, y), (x, y) => this.Y(x, y), dt)
    this.hazards.update(dt)
    this.roses.update(dt)
    const balls = m.balls.flatMap(apart)
    this.harvest.update(m, k, dt)
    this.leaves.update(m, dt, !!this.wears.leaves)
    this.starlings.update(m, dt)
    this.moonbow.update(dt)
    this.bounces.update(dt)
    const night = m.terms.night ? 1 : 0
    this.dusk = near(this.dusk ?? night, night, 4, dt)
    for (const r of this.ripples) r.t += dt
    this.ripples = this.ripples.filter((r) => r.t < 1.2)
    for (const s of this.says) s.t += dt
    this.says = this.says.filter((s) => s.t < 1.1)
    for (const i of [0, 1]) {
      this.flash[i] = near(this.flash[i], 0, 4, dt)
      this.cheer[i] = near(this.cheer[i], 0, 1.5, dt)
    }
    this.heat = near(this.heat, 0.16 + 0.75 * clamp(m.rally / 16), 1.2, dt)
    for (const id of this.trails.keys()) if (!balls.some((b) => b.id === id)) this.trails.delete(id)
    if (!dt) return
    for (const { trail } of this.ends) trail.pts.shift()
    this.ends = this.ends.filter(({ trail }) => trail.pts.length)
    if (m.wait > 0) return
    for (const b of balls) {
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
      t.push(this.X(x, y), this.Y(x, y), dt)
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
    g.alpha = dim
    const { open } = m.terms
    const dusk = this.dusk ?? (m.terms.night ? 1 : 0)
    const night = dusk > 0.01
    const lit = m.p[0].lantern > 0
    /** Whoever watches a match without playing sees every ball. */
    const who = this.marker ? 0 : null
    const lamps = night ? m.lamps(who, k + this.late) : []
    const light = (x: number, y: number) => 1 - dusk + dusk * (night ? lightOn(lamps, x, y) : 0)
    // Between the flakes, only what matters should move, so the clouds are dark there and hardly show.
    const [clouds, sides] = m.terms.snow ? [[0.05, 0.1, 0.24, 0.3 * dim], 0.08] : [[0.08, 0.62, 0.62, (0.35 + this.heat) * dim], 0.25]
    g.shade(STARS, [clouds, [this.tall ? 1 : 0, dusk, open ? 1 : 0, lamps.length], [...this.you, (sides + this.flash[0]) * dim], [...this.foe, (sides + this.flash[1]) * dim], [dim], ...lamps.map((l) => [l.x, l.y, l.a, l.near])], [NEBULA])
    this.fireworks.draw(g, X, Y, m, k + this.late)
    this.skies.snow(g, X, Y)
    this.roses.draw(g, X, Y)
    this.hazards.draw(g, X, Y, m, k, light)
    this.leaves.draw(g, X, Y)
    this.harvest.draw(g, X, Y, m, who)
    this.moonbow.draw(g, X, Y, m, k)
    this.bounces.draw(g, X, Y)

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
    for (let i = 0; i < 15; i++) {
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
    for (const i of [0, 1]) {
      const side = i ? 0.13 : -0.13
      const c = this.cheer[i]
      const [x, y] = this.tall ? [-W + 0.1, -side * 0.75] : [side, -W + 0.12]
      g.text(`${m.score[i]}`, x, y, big * (1 + 0.3 * c), mix(WALL, i ? this.foe : [1, 0.95, 0.75], c), 0.6 + 0.4 * c, 'center', 200, big)
    }

    for (const star of m.sky.stars) this.star(g, star, MOTE.charge, Math.max(0.35, light(star.x, star.y)))
    if (m.well) this.star(g, m.well, MOTE.well, ease(clamp(m.well.left / 60)) * Math.max(0.35, light(m.well.x, m.well.y)))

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

    this.starlings.eggs(g, X, Y, m)

    const guided = this.marker && (dusk <= 0.01 || lit) && m.wait <= 0
    // A Lantern shines through the moon.
    const through = lit && !!m.moon
    if (guided && !through) this.guides(g, m)

    if (m.terms.pair) bond(g, X, Y, m, k)
    for (const b of m.balls.flatMap(apart)) {
      const x = b.px + (b.x - b.px) * k
      const y = b.py + (b.y - b.py) * k
      const c = tint(b, b.loose ? METEOR : SHOT[b.kind])
      if (m.wait > 0 && b.turn === undefined && !m.moon) this.waits(g, m, b)
      const a = m.shown(b, who)
      const strong = b.kind === 'comet' || b.kind === 'stall'
      const trail = this.trails.get(b.id)
      const spot = (p: { x: number; y: number }) => (this.tall ? { x: -p.y, y: p.x } : p)
      // The moon itself hides what is behind it of a trail, but not what reaches past its edge.
      const clear = m.moon ? trail?.pts.filter((p) => !m.hides(spot(p))) : trail?.pts
      // What is left outside doesn't tell when a veiled ball passes the net behind the moon.
      const into = m.hides(b) && clear?.at(-1)
      const seen = m.unveiled(into ? { ...b, x: spot(into).x } : b, who)
      // The player's own shots.
      if (clear && !m.hitter(b) && !b.loose && m.rally) {
        if (this.wears.aurora) aurora(g, clear, this.tall, seen)
        if (this.wears.meteor) sparks(g, clear, 0.0135 + b.r, seen, a)
      }
      if (trail && m.terms.runaway && !b.loose) this.hazards.heat(g, trail.pts, 0.0135 + b.r, clamp((b.quick / m.terms.pace - 1) / m.terms.cap), a)
      trail?.draw(g, ((strong ? 0.015 : 0.011) + (m.terms.snow ? 0 : b.r * 0.8)) * (m.terms.perseids && b.loose ? 1.5 : 1), c, (strong ? 0.9 : 0.6) * seen)
      // Out on one side, it is already coming in on the other.
      const ys = open && Math.abs(y) > W - 0.03 ? [y, y - Math.sign(y) * 2 * W] : [y]
      for (const v of ys) g.disc(X(x, v), Y(x, v), 0.0135 + b.r, scale(mix(c, WHITE, b.loose ? 0.2 : 0.55), 1.5), a, strong ? 0.15 : 0.1, m.terms.snow ? 0.5 * (1 - 0.7 * clamp(b.r / BIG)) : 0.5)
      if (m.terms.snow) this.snowball.ball(g, b, X(x, y), Y(x, y), X(b.dx, b.dy), Y(b.dx, b.dy), a)
      if (b.ride && m.rally) ridden(g, (trail?.pts ?? []).filter((p) => (this.tall ? -p.y : p.x) * b.dir > -END - BOW), X(x, y), Y(x, y), 0.0135 + b.r, laneOf(b.ride.lane), a)
    }
    for (const { trail, c } of this.ends) trail.draw(g, 0.011, c, 0.6)
    if (m.moon) {
      this.dust.draw(g)
      this.skies.eclipse(g, X, Y, m.moon.py + (m.moon.y - m.moon.py) * k)
      if (guided && through) this.guides(g, m)
      for (const b of m.balls) {
        if (m.wait > 0) this.waits(g, m, b)
        const a = m.hides(b) ? m.shown(b, who) : 0
        const [x, y] = [b.px + (b.x - b.px) * k, b.py + (b.y - b.py) * k]
        const serve = !m.rally && !b.loose
        if (a) g.disc(X(x, y), Y(x, y), 0.0135 + b.r, scale(serve ? mix(SHOT.set, WHITE, 0.55) : MOTE.lantern, 1.5), a, serve ? 0.1 : 0.05, 0.5)
      }
    }

    this.hazards.shields(g, X, Y, m, [this.you, this.foe], light)
    if (this.wears.corona) corona(g, X, Y, m.p[0].py + (m.p[0].y - m.p[0].py) * k, this.starlings.half(m, 0), this.you)
    m.p.forEach((p, i) => {
      // This player can always feel where their own paddle is.
      g.alpha = dim * Math.max(light(i ? FACE : -FACE, p.y), i ? 0 : 0.3)
      this.paddle(g, p, i, k, { ...m.terms, half: this.starlings.half(m, i as 0 | 1) })
    })
    g.alpha = dim
    this.starlings.birds(g, X, Y, m, m.p.map((p) => p.py + (p.y - p.py) * k) as [number, number], !!this.wears.starling)
    if (this.marked) this.mark(g, m, k)
    if (this.cursor !== null) {
      const t = clamp(this.cursor, -W, W)
      g.line(X(-FACE - 0.05, t - 0.012), Y(-FACE - 0.05, t - 0.012), X(-FACE - 0.05, t + 0.012), Y(-FACE - 0.05, t + 0.012), 0.002, this.you, 0.7)
    }
    if (!m.moon) this.dust.draw(g)
    this.snowball.dust(g)
    if (m.twist && m.wait > 0) this.announce(g, m)
    for (const s of this.says) g.text(s.text, X(s.x, s.y), Y(s.x, s.y) - s.t * 0.05, s.size, s.c, 1 - ease(clamp((s.t - 0.6) / 0.5)), 'center', 500)
    g.alpha = 1
  }

  /** Where a ball looks as if it will land. Spin and a Well are what make this wrong, and it corrects itself only as the ball comes in. A lantern shows where it really will. */
  private guides(g: Gfx, m: Match) {
    const X = (x: number, y: number) => this.X(x, y)
    const Y = (x: number, y: number) => this.Y(x, y)
    const lit = m.p[0].lantern > 0
    // In a ranked match it is always blue, because some stars look like a lantern.
    const guide = lit ? MOTE.lantern : this.marked ? YOU : this.you
    for (const b of m.balls) {
      if ((b.dir > 0 && !m.sky.nest) || (!lit && (m.hides(b) || (b.dark && b.x < m.net)))) continue
      const path: [number, number][] = []
      const l = m.trace(b, !lit, path)
      // An egg can send it to the other side.
      if (b.dir > 0 && l.dir > 0) continue
      // Whoever has no time for a meteor can leave it.
      if (b.loose) {
        g.ring(X(-FACE, l.y), Y(-FACE, l.y), 0.016, 0.0014, METEOR, 0.6)
        continue
      }
      // Bolder where it shines through the moon.
      path.forEach(([x, y], i) => { if (i % 5 === 4) g.disc(X(x, y), Y(x, y), m.hides({ x, y }) ? 0.0042 : 0.0024, guide, (m.hides({ x, y }) ? 0.4 : 0.14) + 0.36 * (i / path.length)) })
      // One for each of two that circle each other.
      if (l.dir < 0) for (const gap of l.turn === undefined ? [0] : [gapOf(l.turn), -gapOf(l.turn)]) g.ring(X(-FACE, l.y + gap), Y(-FACE, l.y + gap), 0.026 + Math.max(0, l.r), 0.0016, guide, 0.75)
    }
  }

  /** A ball that is about to be served, and which way it will go: all the way to the edge of the sun if it will vanish on the way. */
  private waits(g: Gfx, { wait, moon }: Match, b: Ball) {
    g.ring(this.X(b.x, b.y), this.Y(b.x, b.y), 0.02 + 0.07 * clamp(wait), 0.0016, WALL, 0.8 * (1 - clamp(wait)))
    const [n, slope] = moon ? [12, b.dy / Math.abs(b.dx)] : [3, 0]
    for (let i = 1; i <= n; i++) {
      const far = 0.03 + i * 0.03
      g.disc(this.X(b.dir * far, far * slope), this.Y(b.dir * far, far * slope), 0.004, WALL, 0.7 - (i * 0.45) / n)
    }
  }

  /** What Chaos has picked for the next point. */
  private announce(g: Gfx, { twist, wait }: Match) {
    const a = ease(clamp(wait / 0.3))
    const { name, about } = twist!
    const top = this.tall ? -0.6 : -0.29
    // The small court above a menu only has room for the name.
    const wide = 2 * g.cam.s
    const small = !this.tall && wide < 560
    g.text(name, 0, top, small ? 22 : 34, [1, 0.95, 0.8], a, 'center', 500)
    if (small) return
    const lines = about.match(this.tall ? /.{1,34}(?= |$)/g : /.{1,60}(?= |$)/g) ?? []
    lines.forEach((line, i) => g.text(line.trim(), 0, top + (32 + i * 22) / g.cam.s, 17, [0.62, 0.74, 1], a, 'center', 400))
  }

  /** A white line behind the player's own paddle, and before every serve the word. */
  private mark(g: Gfx, m: Match, k: number) {
    const [p] = m.p
    const y = p.py + (p.y - p.py) * k
    const half = this.starlings.half(m, 0)
    const u = -FACE - 0.062
    g.line(this.X(u, y - half), this.Y(u, y - half), this.X(u, y + half), this.Y(u, y + half), 0.0022, WHITE, 0.95)
    if (m.wait > 0) g.text('You', this.X(-0.84, y), this.Y(-0.84, y), 18, WHITE, 1, 'center', 500)
  }

  /** Lit from within by the stamina it has left, with its boosts in a small ring behind it: a part of the ring and a dot for each in store. */
  private paddle(g: Gfx, p: Player, i: number, k: number, { half, boosts }: Terms) {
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
    if (!boosts) return
    const at = u * (boosts > 1 ? 1.082 : 1.075)
    const x = this.X(at, y)
    const z = this.Y(at, y)
    const stored = Math.floor(p.charge)
    // With more than one, there has to be room to count them.
    const [r, gap] = boosts > 1 ? [0.024, 0.5] : [0.018, 0]
    g.ring(x, z, r, 0.0014, [1, 0.6, 0.2], 0.25)
    for (let n = 0; n < boosts; n++) {
      const full = n < stored
      g.arc(x, z, r, 0.003, -Math.PI / 2 + (n * TAU) / boosts + gap / 2, (TAU / boosts - gap) * clamp(p.charge - n), [1, 0.6, 0.2], full ? 1 : 0.6, full ? 0.03 / boosts : 0)
      const turn = (n * TAU) / stored - Math.PI / 2
      const out = stored > 1 ? 0.0105 : 0
      if (full) g.disc(x + out * Math.cos(turn), z + out * Math.sin(turn), (boosts > 1 ? 0.0045 : 0.0075) + 0.001 * Math.sin(g.t * 4), [1.6, 0.95, 0.35], 1, boosts > 1 ? 0 : 0.03)
    }
  }
}

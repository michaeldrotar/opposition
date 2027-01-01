import { openSound, type Sound as Heard } from 'stubworks/sound'
import { BPM, Composer, ROOT, type Bar, type Tone, type Voice } from './compose'

/** All sound is synthesised: soft bells for events, and music that is written as it plays. */
const SCALE = [0, 2, 4, 7, 9]

export interface NoteOpts { vol?: number; dur?: number; type?: OscillatorType; pan?: number; delay?: number }

/** How often a second the sound is worked out. That takes a third less work than the usual 48000, and dulls only what is above about 14 kHz. */
const RATE = 32000
/** How loud noise and echoes are. At a lower rate, the same noise has more of what is heard. */
const [NOISE, ECHO] = [0.82, 0.41]
const LOUD = 0.7

/** The way to `to`, `loud` or silent so far. */
function gain(to: AudioNode, loud = 0) {
  const node = new GainNode(to.context, { gain: loud })
  node.connect(to)
  return node
}
/** The same from one side, from −1 to 1. */
function from(pan: number, to: AudioNode) {
  const side = new StereoPannerNode(to.context, { pan: Math.max(-1, Math.min(1, pan)) })
  side.connect(to)
  return gain(side)
}
/** Rise to `peak`, then fall away so that it is gone by `end`. */
function swell(level: AudioParam, peak: number, attack: number, at: number, end: number) {
  level.setValueAtTime(0, at)
  level.linearRampToValueAtTime(peak, at + attack)
  level.exponentialRampToValueAtTime(0.0001, end)
}
function wave(to: AudioNode, type: OscillatorType, frequency: number, at: number, end: number, detune = 0) {
  const node = new OscillatorNode(to.context, { type, frequency, detune })
  node.connect(to)
  node.start(at)
  node.stop(end)
  return node
}
function noise(to: AudioNode, buffer: AudioBuffer, at: number, dur: number, skip = 0) {
  const node = new AudioBufferSourceNode(to.context, { buffer })
  node.connect(to)
  node.start(at, skip, dur)
}
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/**
 * The instruments. `waves` are what they are made of: a shape, how many times the pitch of the note,
 * how loud, and how far out of tune. `cut`: where their filter begins. `end`: when a note of some
 * seconds is over.
 */
const VOICES: Record<Voice, { loud: number; attack: number; cut: number; end: (len: number) => number; waves: [OscillatorType, number, number, number?][] }> = {
  pad: { loud: 0.05, attack: 0, cut: 420, end: (len) => len * 1.5, waves: [['triangle', 1, 1, -6], ['sawtooth', 1, 0.3, 7]] },
  bass: { loud: 0.24, attack: 0.015, cut: 700, end: (len) => len + 0.25, waves: [['triangle', 1, 1], ['sine', 2, 0.25]] },
  pluck: { loud: 0.085, attack: 0.006, cut: 2600, end: () => 0.9, waves: [['triangle', 1, 1], ['sine', 3, 0.18]] },
  lead: { loud: 0.13, attack: 0.03, cut: 2200, end: (len) => len + 0.7, waves: [['triangle', 1, 0.8], ['sine', 2, 0.2]] },
  kick: { loud: 0.3, attack: 0.005, cut: 400, end: () => 0.32, waves: [['sine', 1, 1]] },
  tick: { loud: 0.05, attack: 0.002, cut: 6500, end: () => 0.07, waves: [] },
}
/** A bell: how many times its pitch, and how loud. */
const BELL = [[1, 1], [2.01, 0.28], [3.02, 0.1]]
/** The shape of a rally's tune, as steps up the chord. */
const TURNS = [0, 1, 2, 1, 3, 2, 4, 2, 1, 2, 3, 1, 2, 0, 1, 0]

export class Sound {
  private ctx: AudioContext | null = null
  /** Whether the game may be heard, once there is a context. */
  private heard?: Heard
  private fx!: GainNode
  private tune!: GainNode
  private hiss!: AudioBuffer
  private composer = new Composer()
  private bars: { at: number; bar: Bar }[] = []
  private nextBar = 0
  private step = 0
  /** How lively the match is, 0 to 1. The music follows. */
  heat = 0.4
  private last = new Map<number, number>()
  private on = true
  /** Where bells are heard. */
  private bells!: GainNode
  /** For a call that is heard while the player is elsewhere. */
  private calls!: GainNode

  /** `background`: the player wants to hear the game while they are elsewhere. */
  constructor(private background: () => boolean) {}

  /** Browsers may only allow sound after a gesture. Safe to call at any time. */
  unlock() {
    if (this.ctx) return
    try {
      const c = (this.ctx = new AudioContext({ sampleRate: RATE }))
      // Old echoes die away unheard before the engine rests, or they would come back with the sound.
      const { out } = (this.heard = openSound(c, { audible: () => this.on, background: this.background, linger: () => 3 }))
      const limit = new DynamicsCompressorNode(c)
      out.connect(limit).connect(c.destination)
      this.hiss = c.createBuffer(2, c.sampleRate * 3.2, c.sampleRate)
      for (const ch of [0, 1]) {
        const d = this.hiss.getChannelData(ch)
        d.forEach((_, i) => { d[i] = NOISE * (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2 })
      }
      const echo = this.echo(out)
      this.fx = this.bells = gain(out, LOUD * 0.5)
      this.tune = gain(out, 0.3825)
      this.fx.connect(echo)
      this.tune.connect(echo)
      this.calls = gain(limit, this.on ? LOUD : 0)
      setInterval(() => this.write(), 100)
    } catch {
      this.ctx = null
    }
  }
  /** Whatever goes in comes out as an echo. */
  private echo(to: AudioNode) {
    const room = new ConvolverNode(to.context, { buffer: this.hiss })
    room.connect(to)
    return gain(room, ECHO)
  }
  /** Turn all sound on or off. */
  turn(on: boolean) {
    this.on = on
    if (this.ctx) this.calls.gain.setTargetAtTime(on ? LOUD : 0, this.ctx.currentTime, 0.003)
    this.follow()
  }
  /** After a change of what the player wants to hear. */
  follow() { this.heard?.follow() }

  /** Keep a little more written than has been heard. */
  private write() {
    const c = this.ctx!
    if (c.state !== 'running') return
    if (this.nextBar < c.currentTime) this.nextBar = c.currentTime + 0.15
    const beat = 60 / BPM
    // On a hidden page this runs only once a second.
    while (this.nextBar < c.currentTime + (document.hidden ? 1.6 : 0.6)) {
      const bar = this.composer.next(this.heat)
      this.bars = [...this.bars.slice(-2), { at: this.nextBar, bar }]
      // Also while muted, so that unmuting is heard at once and not from the next bar.
      for (const t of bar.tones) this.perform(t, this.nextBar + t.at * beat + (t.voice === 'pad' ? 0 : Math.random() * 0.012), t.len * beat)
      this.nextBar += 4 * beat
    }
  }

  private perform({ voice, midi, vel, pan }: Tone, t: number, len: number) {
    const { loud, attack, cut, end: over, waves } = VOICES[voice]
    const end = t + over(len)
    const peak = loud * vel
    const g = from(pan, this.tune)
    const filter = new BiquadFilterNode(g.context, { type: voice === 'tick' ? 'highpass' : 'lowpass', frequency: cut })
    const { frequency } = filter
    // What it lets through moves so slowly that nobody hears the steps.
    frequency.automationRate = 'k-rate'
    filter.connect(g)
    const [first] = waves.map(([type, times, amp, detune]) => wave(gain(filter, amp), type, hz(midi) * times, t, end, detune))
    if (voice === 'pad') {
      frequency.setValueAtTime(cut, t)
      frequency.linearRampToValueAtTime(900 + 700 * this.heat, t + len * 0.5)
      frequency.linearRampToValueAtTime(400, end)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(peak, t + len * 0.35)
      g.gain.setValueAtTime(peak, t + len * 0.8)
      g.gain.linearRampToValueAtTime(0, end)
    } else swell(g.gain, peak, attack, t, end)
    if (voice === 'bass') {
      frequency.setValueAtTime(cut, t)
      frequency.exponentialRampToValueAtTime(180, t + len + 0.1)
    } else if (voice === 'lead') {
      const depth = new GainNode(g.context, { gain: 0 })
      depth.gain.setValueAtTime(0, t)
      depth.gain.linearRampToValueAtTime(8, t + 0.7)
      depth.connect(first.detune)
      wave(depth, 'sine', 5, t, end)
    } else if (voice === 'kick') first.frequency.exponentialRampToValueAtTime(40, t + 0.15)
    else if (voice === 'tick') noise(filter, this.hiss, t, 0.08)
  }

  /** The next note of a tune that follows the music's chords, so that a rally plays a melody. */
  reply(mine: boolean, lift: number, o: NoteOpts) {
    const now = this.ctx?.currentTime ?? 0
    const chord = this.bars.findLast((b) => b.at <= now)?.bar.chord
    if (!chord) return this.note(mine ? 0 : 3, o)
    const i = TURNS[this.step++ % TURNS.length] + lift
    this.tone(chord[i % 3] + 12 * (1 + Math.floor(i / 3)) + (mine ? 0 : 12), o)
  }

  /** A bell. Any integer `degree` works; higher is higher. */
  note(degree: number, o: NoteOpts) {
    const n = SCALE.length
    const d = Math.round(degree)
    this.tone(ROOT + (this.bars.at(-1)?.bar.shift ?? 0) + 12 + 12 * Math.floor(d / n) + SCALE[((d % n) + n) % n], o)
  }
  private tone(midi: number, { vol = 0.5, dur = 1.6, type = 'sine', pan = 0, delay = 0 }: NoteOpts) {
    const now = this.now
    // The same pitch twice at once would only be noise.
    if (now === null || (!delay && now - (this.last.get(midi) ?? -1) < 0.045)) return
    this.last.set(midi, now)
    while (midi > 100) midi -= 12
    const t = now + delay
    const g = from(pan, this.bells)
    swell(g.gain, vol * 0.35, 0.008, t, t + dur)
    for (const [times, amp] of BELL) wave(gain(g, amp), type, hz(midi) * times, t, t + dur)
  }
  /** What time it is for the sound, if there is any. */
  private get now() { return this.on && this.ctx?.state === 'running' ? this.ctx.currentTime : null }
  /** Rising arpeggio for something good. */
  chime(from = 5, n = 4, vol = 0.5) {
    for (let i = 0; i < n; i++) this.note(from + i * 2, { vol: vol * (1 - i * 0.1), dur: 2.4, delay: i * 0.09 })
  }
  /** A chime that a player who is elsewhere hears as well, with an echo of its own. Everything else stays silent meanwhile. */
  async call() {
    if (!this.heard || this.heard.open || !this.on) return this.chime()
    await this.heard.stay(7)
    this.bells = gain(this.calls, 0.5)
    this.bells.connect(this.echo(this.calls))
    this.chime()
    this.bells = this.fx
  }
  /** Something soft that rubs or falls apart, such as snow. It gets duller, from one pitch to the other. */
  hush({ vol, pan, dur, from: high, to }: { vol: number; pan: number; dur: number; from: number; to: number }) {
    const t = this.now
    if (t === null) return
    const g = from(pan, this.fx)
    const filter = new BiquadFilterNode(g.context, { type: 'lowpass' })
    filter.frequency.setValueAtTime(high, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + dur)
    filter.connect(g)
    swell(g.gain, vol * 0.6, 0.012, t, t + dur)
    noise(filter, this.hiss, t, dur, Math.random() * 0.2)
  }
  /** Soft low thud. */
  thud(vol: number) {
    const t = this.now
    if (t === null) return
    const g = gain(this.fx)
    g.gain.setValueAtTime(vol * 0.8, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5)
    const low = wave(g, 'sine', 110, t, t + 0.5)
    low.frequency.setValueAtTime(110, t)
    low.frequency.exponentialRampToValueAtTime(38, t + 0.25)
  }
}

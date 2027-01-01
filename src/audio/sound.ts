import { echo, gain, hiss, hz, Music, noise, place, swell, wave, type Mood, type Tone } from 'stubworks/music'
import { openSound, type Sound as Heard } from 'stubworks/sound'

/** All sound is synthesised: soft bells for events, and music that is written as it plays. */
const MOOD: Mood = {
  root: 48, bpm: 96, mode: [0, 2, 4, 5, 7, 9, 11], scale: [0, 2, 4, 7, 9],
  parts: ['walk', 'song', 'bare', 'full', 'open'],
  turns: [[3, 0, 4, 5], [0, 4, 1, 3], [5, 4, 3, 4], [3, 3, 0, 4], [1, 5, 3, 0], [0, 2, 5, 3]],
}

/** How often a second the sound is worked out. That takes a third less work than the usual 48000, and dulls only what is above about 14 kHz. */
const RATE = 32000
/** How loud noise and echoes are. At a lower rate, the same noise has more of what is heard. */
const [NOISE, ECHO] = [0.82, 0.41]
const LOUD = 0.7

/**
 * The instruments. `waves` are what they are made of: a shape, how many times the pitch of the note,
 * how loud, and how far out of tune. `cut`: where their filter begins. `end`: when a note of some
 * seconds is over.
 */
const VOICES: Record<Tone['voice'], { loud: number; attack: number; cut: number; end: (len: number) => number; waves: [OscillatorType, number, number, number?][] }> = {
  pad: { loud: 0.05, attack: 0, cut: 420, end: (len) => len * 1.5, waves: [['triangle', 1, 1, -6], ['sawtooth', 1, 0.3, 7]] },
  bass: { loud: 0.24, attack: 0.015, cut: 700, end: (len) => len + 0.25, waves: [['triangle', 1, 1], ['sine', 2, 0.25]] },
  pluck: { loud: 0.085, attack: 0.006, cut: 2600, end: () => 0.9, waves: [['triangle', 1, 1], ['sine', 3, 0.18]] },
  lead: { loud: 0.13, attack: 0.03, cut: 2200, end: (len) => len + 0.7, waves: [['triangle', 1, 0.8], ['sine', 2, 0.2]] },
  kick: { loud: 0.3, attack: 0.005, cut: 400, end: () => 0.32, waves: [['sine', 1, 1]] },
  tick: { loud: 0.05, attack: 0.002, cut: 6500, end: () => 0.07, waves: [] },
}

export class Sound extends Music {
  private ctx: AudioContext | null = null
  /** Whether the game may be heard, once there is a context. */
  private heard?: Heard
  private fx!: GainNode
  private tune!: GainNode
  private hiss!: AudioBuffer
  private on = true
  /** For a call that is heard while the player is elsewhere. */
  private calls!: GainNode

  /** `background`: the player wants to hear the game while they are elsewhere. */
  constructor(private background: () => boolean) { super(MOOD) }

  /** Browsers may only allow sound after a gesture. Safe to call at any time. */
  unlock() {
    if (this.ctx) return
    try {
      const c = (this.ctx = new AudioContext({ sampleRate: RATE }))
      // Old echoes die away unheard before the engine rests, or they would come back with the sound.
      const { out } = (this.heard = openSound(c, { audible: () => this.on, background: this.background, linger: () => 3 }))
      const limit = new DynamicsCompressorNode(c)
      out.connect(limit).connect(c.destination)
      this.hiss = hiss(c, 3.2, NOISE)
      const room = echo(out, this.hiss, ECHO)
      this.fx = gain(out, LOUD * 0.5)
      this.tune = gain(out, 0.3825)
      this.fx.connect(room)
      this.tune.connect(room)
      this.calls = gain(limit, this.on ? LOUD : 0)
      this.begin(c, {
        out: this.fx,
        loud: () => this.on ? 1 : 0,
        // Also while muted, so that unmuting is heard at once and not from the next bar.
        perform: ({ tones }, at, beat) => { for (const t of tones) this.perform(t, at + t.at * beat + (t.voice === 'pad' ? 0 : Math.random() * 0.012), t.len * beat) },
      })
    } catch {
      this.ctx = null
    }
  }
  /** Turn all sound on or off. */
  turn(on: boolean) {
    this.on = on
    if (this.ctx) this.calls.gain.setTargetAtTime(on ? LOUD : 0, this.ctx.currentTime, 0.003)
    this.follow()
  }
  /** After a change of what the player wants to hear. */
  follow() { this.heard?.follow() }

  private perform({ voice, midi, vel, pan }: Tone, t: number, len: number) {
    const { loud, attack, cut, end: over, waves } = VOICES[voice]
    const end = t + over(len)
    const peak = loud * vel
    const g = gain(place(this.tune, pan))
    const filter = new BiquadFilterNode(g.context, { type: voice === 'tick' ? 'highpass' : 'lowpass', frequency: cut })
    const { frequency } = filter
    // What it lets through moves so slowly that nobody hears the steps.
    frequency.automationRate = 'k-rate'
    filter.connect(g)
    const [first] = waves.map(([type, times, amp, detune]) => {
      // Chrome plays it a little differently if the pitch is only set afterwards, as `wave` does.
      const node = new OscillatorNode(g.context, { type, frequency: hz(midi) * times, detune })
      node.connect(gain(filter, amp))
      node.start(t)
      node.stop(end)
      return node
    })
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

  /** A chime that a player who is elsewhere hears as well, with an echo of its own. Everything else stays silent meanwhile. */
  async call() {
    if (!this.heard || this.heard.open || !this.on) return this.chime()
    await this.heard.stay(7)
    this.out = gain(this.calls, 0.5)
    this.out.connect(echo(this.calls, this.hiss, ECHO))
    this.chime()
    this.out = this.fx
  }
  /** Something soft that rubs or falls apart, such as snow. It gets duller, from one pitch to the other. */
  hush({ vol, pan, dur, from: high, to }: { vol: number; pan: number; dur: number; from: number; to: number }) {
    const t = this.now
    if (t === null) return
    const g = gain(place(this.fx, pan))
    const filter = new BiquadFilterNode(g.context, { type: 'lowpass' })
    filter.frequency.setValueAtTime(high, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + dur)
    filter.connect(g)
    swell(g.gain, vol * 0.6, 0.012, t, t + dur)
    noise(filter, this.hiss, t, dur, Math.random() * 0.2)
  }
}

/**
 * Writes the music, a bar at a time and never the same way twice.
 *
 * A piece is a chain of eight-bar sections. Each one picks two chord progressions,
 * a set of instruments and a short tune, states the tune, answers it, varies it
 * and lets it rest. `heat` (0 to 1) is how lively the match is: it chooses
 * fuller sections and adds notes to the ones being played.
 */
export type Voice = 'pad' | 'bass' | 'pluck' | 'lead' | 'kick' | 'tick'
/** `at` and `len` are in beats, from the start of the bar. */
export interface Tone { voice: Voice; midi: number; at: number; len: number; vel: number; pan: number }
/** `chord`: its notes, from the bottom. `shift`: how far the key is from where the music began. */
export interface Bar { tones: Tone[]; chord: number[]; shift: number }

export const BPM = 96
export const ROOT = 48
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
/** The music begins with the first one. `heat`: when it suits the match. */
const PARTS: { voices: Voice[]; heat: number }[] = [
  { voices: ['pad', 'bass', 'pluck'], heat: 0.4 },
  { voices: ['pad', 'bass', 'lead', 'tick'], heat: 0.55 },
  { voices: ['bass', 'pluck', 'lead', 'kick', 'tick'], heat: 0.7 },
  { voices: ['pad', 'bass', 'pluck', 'lead', 'kick', 'tick'], heat: 0.95 },
  { voices: ['pad', 'pluck'], heat: 0.15 },
]
/** Four chords, as steps of the scale, each held for one bar. */
const TURNS = [[3, 0, 4, 5], [0, 4, 1, 3], [5, 4, 3, 4], [3, 3, 0, 4], [1, 5, 3, 0], [0, 2, 5, 3]]
/** Beat patterns for two bars of tune; the gaps matter as much as the notes. */
const TUNES = [
  [0, 1.5, 2, 4, 5.5],
  [0, 1, 2.5, 3, 6],
  [0.5, 1, 2, 3.5, 4],
  [0, 3, 4, 4.5, 5],
  [1, 1.5, 2, 4, 6, 6.5],
  [0, 2, 3, 3.5, 5],
  [0, 0.5, 1.5, 4, 4.5, 5.5],
]
const FIGURES = [
  [0, 2, 1, 3, 2, 4, 3, 1],
  [0, 1, 2, 4, 3, 2, 1, 2],
  [4, 2, 3, 1, 2, 0, 1, 2],
  [0, 3, 1, 4, 2, 3, 0, 1],
  [2, 4, 3, 5, 4, 2, 1, 3],
]
const BASS = [
  [[0, 0, 1.8], [2, 4, 1.6]],
  [[0, 0, 2.6], [3, 4, 0.8]],
  [[0, 0, 1.2], [1.5, 0, 0.8], [2.5, 4, 1.2]],
  [[0, 0, 0.9], [1, 7, 0.8], [2, 4, 0.9], [3, 2, 0.8]],
]
const SHIFTS = [0, 5, -2, 3, -4]
/** Where the fingers begin. */
const HOME = [55, 59, 64, 69]

/** Any of them, but not the same again. */
const pick = <T>(list: readonly T[], not?: T): T => {
  const from = list.filter((x) => x !== not)
  return from[Math.floor(Math.random() * from.length)]
}

export class Composer {
  private bar = 0
  private shift = 0
  private part = PARTS[0]
  private turn: number[] = []
  private back: number[] = []
  private tune: { at: number; step: number }[] = []
  private figure = FIGURES[0]
  private bass = BASS[0]
  private hand = HOME

  private section(heat: number) {
    if (this.bar) {
      const far = PARTS.map((part) => part === this.part ? Infinity : Math.abs(part.heat - heat) + Math.random() * 0.7)
      this.part = PARTS[far.indexOf(Math.min(...far))]
    }
    if (this.bar && this.bar % 32 === 0) this.shift = pick(SHIFTS, this.shift)
    this.turn = pick(TURNS, this.turn)
    this.back = pick(TURNS, this.turn)
    this.figure = pick(FIGURES, this.figure)
    this.bass = pick(BASS, this.bass)
    let step = pick([2, 4, 5, 7])
    this.tune = pick(TUNES).map((at) => {
      const t = { at, step }
      step += pick([-2, -1, -1, 1, 1, 2, 3])
      if (step > 9) step -= 4
      if (step < 0) step += 3
      return t
    })
  }

  next(heat: number): Bar {
    const k = this.bar % 8
    if (k === 0) this.section(heat)
    this.bar++
    const { voices } = this.part
    const deg = (k < 4 ? this.turn : this.back)[k % 4]
    /** A step of the scale, counted from the key's root. */
    const at = (step: number) => ROOT + this.shift + 12 * Math.floor(step / 7) + MAJOR[((step % 7) + 7) % 7]
    const chord = [0, 2, 4, k % 2 ? 8 : 6].map((s) => at(deg + s))
    const tones: Tone[] = []
    const add = (voice: Voice, midi: number, t: number, len: number, vel: number, pan = 0) => tones.push({ voice, midi, at: t, len, vel: vel * (0.85 + Math.random() * 0.3), pan })

    if (voices.includes('pad')) {
      // Each finger moves to the nearest note of the new chord, without straying far from the middle.
      const near = (n: number, to: number) => n + 12 * Math.round((to - n) / 12)
      this.hand = chord.map((n, i) => near(n, this.hand[i] * 0.6 + HOME[i] * 0.4))
      this.hand.forEach((n, i) => add('pad', n, 0, 4, i ? 0.8 : 1, (i / 3 - 0.5) * 1.2))
    }
    if (voices.includes('bass')) {
      const low = at(deg) - (at(deg) > 50 ? 12 : 0)
      for (const [t, s, len] of this.bass) if (!t || Math.random() < 0.85) add('bass', low + at(deg + s) - at(deg), t, len, t ? 0.7 : 1)
      if (k === 7) add('bass', low + at(deg + 1) - at(deg), 3.5, 0.5, 0.6)
    }
    if (voices.includes('pluck')) {
      const fill = 0.35 + 0.5 * heat
      this.figure.forEach((s, i) => {
        if (Math.random() > (i % 2 ? fill : fill + 0.25) || (k === 7 && i > 3)) return
        const n = chord[s % 4] + 12 * (1 + Math.floor(s / 4))
        add('pluck', n > 84 ? n - 12 : n, i / 2, 0.9, i % 4 ? 0.65 : 0.9, i % 2 ? 0.45 : -0.45)
      })
    }
    if (voices.includes('lead')) {
      // Said, answered a little differently, said again, and left to ring.
      const half = k % 2
      if (k < 6)
        for (const n of this.tune) {
          const t = n.at - half * 4
          if (t < 0 || t >= 4) continue
          const turned = k > 1 && k < 4 && half ? 1 : k > 3 && half ? -2 : 0
          let s = n.step + turned
          // Long and strong beats belong to the chord.
          if (t % 2 === 0) while (![0, 2, 4].includes((((s - deg) % 7) + 7) % 7)) s--
          add('lead', at(s) + 12, t, 1.4, 0.9, 0.12)
        }
      else if (k === 6) add('lead', at(deg + 4) + 12, 0, 5, 0.75, 0.12)
    }
    if (voices.includes('kick')) for (const t of heat > 0.6 ? [0, 1.5, 2] : [0, 2]) add('kick', 36, t, 0.3, t % 2 ? 0.5 : 0.9)
    if (voices.includes('tick'))
      for (let i = 1; i < 8; i++) if (i % 4 === 2 || (Math.random() < heat * 0.6 && k !== 6)) add('tick', 84, i / 2, 0.1, i % 4 === 2 ? 0.9 : 0.45, i % 2 ? 0.5 : -0.3)
    return { tones, chord, shift: this.shift }
  }
}

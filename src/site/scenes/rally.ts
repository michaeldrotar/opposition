import { along, chance, ease, lerp, paddle, place, trail, type Field, type G, type Point } from './pen'

/** A rally that never ends, `beat` seconds for each way. */
export class Rally {
  constructor(private beat: number, private seed: number, private wide: number, private bends: number) {}
  private spot(n: number) { return (chance(n + this.seed) * 2 - 1) * this.wide }
  /** Which hit was the last one, how long ago, and where. */
  last(t: number) { const n = Math.floor(t / this.beat); return { n, side: n & 1, ago: t - n * this.beat, v: this.spot(n) } }
  ball(field: Field, t: number): Point {
    const { n, side, ago } = this.last(t)
    const k = ago / this.beat
    const bend = (chance(n * 3 + this.seed) - 0.5) * 2 * this.bends
    return place(field, side ? 1 - k : k, lerp(this.spot(n), this.spot(n + 1), k) + bend * Math.sin(k * Math.PI) * 0.6)
  }
  /** What the ball leaves behind it for some seconds. */
  trail(g: G, field: Field, t: number, secs: number, wide: number, color: string, a = 1) {
    trail(g, along(33, (k) => this.ball(field, t - secs * (1 - k))), wide, color, a)
  }
  paddle(field: Field, side: number, t: number): Point {
    const k = t / this.beat
    const n = Math.floor((k - side) / 2) * 2 + side
    return place(field, side, lerp(this.spot(n), this.spot(n + 2), ease(((k - n) / 2 - 0.12) / 0.7)))
  }
  /** Both paddles. Whichever hit the ball lights up. */
  paddles(g: G, field: Field, t: number, long: number, colors: string[], fade: number) {
    const { side, ago } = this.last(t)
    colors.forEach((color, i) => paddle(g, ...this.paddle(field, i, t), long, field.up, color, i === side ? Math.exp(-ago * fade) : 0))
  }
}

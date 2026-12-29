import { TICK, type Input, type Match } from '../core/sim'

export type Means = 'mouse' | 'touch' | 'keys'

/** How fast the keys move a paddle that follows a pointer at once. */
const KEYS = 1.1

/** The player's hands: a mouse, fingers or keys, turned into the same input. */
export class Hands {
  means: Means = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'
  /** Where a pointer wants the paddle, if one steers. */
  target: number | null = null
  /** The paddle stops when the finger lifts, instead of going on to where it was. */
  stopOnLift = false
  onChange = () => {}
  private up = false
  private down = false
  private finger: number | null = null
  private pressed = false

  constructor(view: HTMLElement, private across: (x: number, y: number) => number, private live: () => boolean) {
    view.addEventListener('pointerdown', (e) => {
      if (!this.live()) return
      e.preventDefault()
      if (e.pointerType === 'mouse') {
        this.aim(e, 'mouse')
        this.burst()
      } else if (this.finger === null) {
        this.finger = e.pointerId
        this.aim(e, 'touch')
      } else this.burst()
    })
    addEventListener('pointermove', (e) => {
      if (!this.live()) return
      if (e.pointerType === 'mouse') this.aim(e, 'mouse')
      else if (e.pointerId === this.finger) this.aim(e, 'touch')
    })
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, (e) => {
      if (e.pointerId !== this.finger) return
      this.finger = null
      if (this.stopOnLift) this.target = null
    })
    addEventListener('blur', () => this.letGo())
  }

  private use(m: Means) {
    if (this.means === m) return
    this.means = m
    this.onChange()
  }
  private aim(e: PointerEvent, m: Means) {
    this.use(m)
    this.up = this.down = false
    this.target = this.across(e.clientX, e.clientY)
  }
  burst() { this.pressed = true }
  letGo() {
    this.up = this.down = this.pressed = false
    this.finger = null
  }
  /** A new match starts with the paddle at rest. */
  rest() {
    this.letGo()
    this.target = null
  }

  /** True if the key is one that plays. */
  key(code: string, down: boolean, repeat = false) {
    const up = ['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(code)
    const dn = ['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(code)
    if (code === 'Space') {
      if (down && !repeat) this.burst()
      return true
    }
    if (!up && !dn) return false
    if (down) this.use('keys')
    this.target = null
    if (up) this.up = down
    else this.down = down
    return true
  }

  /** Once per tick. */
  read({ p: [me], terms: { lim, walk } }: Match): Input {
    const dir = Number(this.down) - Number(this.up)
    const y = this.target ?? (walk === Infinity ? me.y + dir * KEYS * TICK : dir ? dir * lim : me.y)
    const burst = this.pressed
    this.pressed = false
    return { to: Math.round(Math.max(-lim, Math.min(lim, y)) * 1000), burst }
  }
}

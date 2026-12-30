import { TICK, WALK, type Input, type Match } from '../core/sim'

export type Means = 'mouse' | 'touch' | 'keys' | 'pad'

/** Ticks for which a key has to be held before a fast paddle goes at full speed, so that a tap moves it only a little. */
const PRESS = 15

/** The keys that work the menus. */
const MENU = /^(Arrow(Up|Down|Left|Right)|Key[WASDI]|Enter|Tab|Space|Escape)$/

const usual = (): Means => (matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse')

/** The player's hands: a mouse, fingers, keys or a controller, turned into the same input. */
export class Hands {
  means = usual()
  /** Where a pointer wants the paddle, if one steers. */
  target: number | null = null
  private follows = true
  /** The paddle stops when the finger lifts, instead of going on to where it was. */
  stopOnLift = false
  onChange = () => {}
  private up = false
  private down = false
  /** Ticks for which the keys have been held. */
  private held = 0
  /** How far a stick leans, from -1 to 1, and how much of a thousandth it has yet to move the paddle. */
  private stick = 0
  private owed = 0
  private finger: number | null = null
  private pressed = false

  constructor(view: HTMLElement, private across: (x: number, y: number) => number, private live: () => boolean) {
    // In menus, whatever is used last counts, and anything takes over from a controller at once. A mouse that rests is not in use.
    const other = (e: PointerEvent) => { if (!(this.live() && this.ignores(e)) && (this.means === 'pad' || !this.live()) && (e.type === 'pointerdown' || e.movementX || e.movementY)) this.use(e.pointerType === 'mouse' ? 'mouse' : 'touch') }
    addEventListener('pointerdown', other, true)
    addEventListener('pointermove', other, true)
    addEventListener('keydown', ({ code, target }) => { if (this.means === 'pad' || (!this.live() && MENU.test(code) && !(target as Element).matches('input:not([type="range"])'))) this.use('keys') }, true)
    view.addEventListener('pointerdown', (e) => {
      if (!this.live()) return
      e.preventDefault()
      if (e.pointerType === 'mouse') {
        if (!this.ignores(e)) this.aim(e, 'mouse')
        this.boost()
      } else if (this.finger === null) {
        this.finger = e.pointerId
        this.aim(e, 'touch')
      } else this.boost()
    })
    addEventListener('pointermove', (e) => {
      if (!this.live() || this.means === 'pad' || this.ignores(e)) return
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

  /** Whether the mouse moves the paddle. If not, all it does in a match is boost. */
  follow(mouse: boolean) {
    this.follows = mouse
    if (!mouse && this.means === 'mouse') this.target = null
  }
  private ignores(e: PointerEvent) { return !this.follows && e.pointerType === 'mouse' }

  use(m: Means) {
    if (this.means === m) return
    this.means = m
    this.up = this.down = false
    this.stick = 0
    this.target = null
    this.onChange()
  }
  /** Whatever this device usually has, now that the controller is gone. */
  rely() { this.use(usual()) }
  private aim(e: PointerEvent, m: Means) {
    this.use(m)
    this.up = this.down = false
    this.target = this.across(e.clientX, e.clientY)
  }
  boost() { this.pressed = true }
  letGo() {
    this.up = this.down = this.pressed = false
    this.stick = 0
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
      if (down && !repeat) this.boost()
      return true
    }
    if (!up && !dn) return false
    if (down) this.use('keys')
    this.target = null
    if (up) this.up = down
    else this.down = down
    return true
  }

  /** A controller: `dir` is what its d-pad says, which works like keys. */
  lean(dir: number, stick: number) {
    this.up = dir < 0
    this.down = dir > 0
    this.stick = stick
  }

  /** Once per tick. */
  read({ p: [me], terms: { lim, walk } }: Match): Input {
    const { stick } = this
    const dir = Math.sign(stick) || Number(this.down) - Number(this.up)
    const boost = this.pressed
    this.held = dir ? this.held + 1 : 0
    const slowly = (stick ? Math.abs(stick) < 1 : walk > WALK && this.held < PRESS) && !boost && me.armed <= 0 && me.dash <= 0
    const pace = stick ? stick * walk : dir * (WALK + ((walk - WALK) * this.held) / PRESS)
    const y = this.target ?? (slowly ? me.y + pace * TICK + this.owed : dir ? dir * lim : me.y)
    // A stick can ask for less than a thousandth per tick.
    this.owed = stick && slowly ? y - Math.round(y * 1000) / 1000 : 0
    this.pressed = false
    return { to: Math.round(Math.max(-lim, Math.min(lim, y)) * 1000), boost }
  }
}

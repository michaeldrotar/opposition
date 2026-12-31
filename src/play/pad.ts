import { lookOf } from 'stubworks/look'
import { BUTTON, buttonsOf, openPads, type Pad as Read } from 'stubworks/pad'
import { Focus } from './focus'
import type { Hands } from './hands'
import { fromStudio } from '../net/studio'

const { bottom: BOTTOM, top: TOP, view: VIEW, menu: MENU } = BUTTON
const SHOULDERS = [BUTTON.leftShoulder, BUTTON.rightShoulder, BUTTON.leftTrigger, BUTTON.rightTrigger]

/** A stick at rest is never quite in the middle, and few reach the very end. */
const REST = 0.18, FULL = 0.92
/** Milliseconds after a match in which nothing can be selected, so that a press meant for the match does nothing else. */
const CALM = 600

/** How fast the paddle should go, from -1 to 1, for a stick from -1 to 1. Slow in the middle, to place it well. */
export function steer(stick: number) {
  const far = Math.min(1, Math.max(0, (Math.abs(stick) - REST) / (FULL - REST)))
  return Math.sign(stick) * far ** 1.5 || 0
}

interface Game {
  playing: () => boolean
  /** The court goes up the screen, and paddles move left and right. */
  upright: () => boolean
  back: () => void
  pause: () => void
  /** Open the settings on the main menu, or close them. */
  menu: () => void
  settings: () => void
  /** Turn the details on or off. */
  details: () => void
  /** The controller that was in use is gone. */
  lost: () => void
}
let keyboard: Promise<{ openKeyboard(field: HTMLInputElement): Promise<boolean> }> | undefined
/** The studio’s keyboard for controllers. If it can’t be reached, the next try asks again. */
const load = () => (keyboard ??= fromStudio<Awaited<NonNullable<typeof keyboard>>>('keyboard/keyboard.js').catch((e) => {
  keyboard = undefined
  throw e
}))

/** A controller: it steers through the player's hands like a key does, and works the menus. */
export class Pad {
  /** The one in use has been unplugged, and nothing was played since. */
  lost = false
  readonly focus = new Focus()
  /** Only those whose buttons are known to be where they should be. */
  private pads = openPads({ trigger: 0.5, standard: true })
  private used?: Gamepad
  /** When something can be selected. */
  private calm = 0
  /** The keyboard has the controller. */
  private typing = false

  constructor(private hands: Hands, private game: Game) {
    addEventListener('gamepadconnected', () => void load().catch(() => {}))
  }

  /** What to press, for the lists of controls: in a match, in menus and only on the main menu. */
  controls(): { pad: [what: string, how: string][]; menu: [what: string, how: string][]; home: [what: string, how: string] } {
    const id = this.used?.id ?? ''
    const { confirm, back } = buttonsOf(id)
    const look = lookOf(id)
    return {
      pad: [['Move', 'Left stick or d-pad'], ['Boost', `${look[BOTTOM].picture} or shoulder button`], ['Pause', look[MENU].picture], ['Settings', look[VIEW].picture]],
      menu: [['Select', look[confirm].picture], ['Back', look[back].picture], ['Details', look[TOP].picture]],
      home: ['Settings', look[MENU].picture],
    }
  }
  /** Some controller can vibrate, as far as the browser knows. */
  get rumbles() { return [...(navigator.getGamepads?.() ?? [])].some((pad) => pad?.mapping === 'standard' && pad.vibrationActuator) }
  rumble() {
    if (this.hands.means === 'pad') void this.used?.vibrationActuator?.playEffect('dual-rumble', { duration: 60, strongMagnitude: 0.2, weakMagnitude: 0.45 }).catch(() => {})
  }

  /** Once per frame. Browsers tell nothing about a controller unless they are asked. */
  poll(now: number) {
    if (this.typing) return
    const { hands, game } = this
    const pad = this.pads.read(now)
    const seen = document.hasFocus()
    const fresh = hands.means !== 'pad'
    const playing = game.playing()
    if (playing) this.lost = false
    const other = this.used?.id !== pad?.gamepad.id
    this.used = pad?.gamepad
    if (seen && pad?.acts) {
      this.lost = false
      hands.use('pad')
    }
    if (hands.means !== 'pad') return
    if (!pad) {
      this.lost = playing
      hands.rely()
      return game.lost()
    }
    if (other && !fresh) hands.onChange()
    if (!seen) return hands.lean(0, 0)
    // Browsers show a controller only once a button is pressed. That press just says that it is there.
    const pressed = pad.first ? [] : pad.pressed
    if (playing) {
      const [less, more] = game.upright() ? [14, 15] : [12, 13]
      hands.lean(Number(pad.down[more]) - Number(pad.down[less]), steer(game.upright() ? pad.x : pad.y))
      if (pressed[BOTTOM] || SHOULDERS.some((b) => pressed[b])) hands.boost()
      // A direction that is still held when the match stops moves nothing.
      this.pads.settle()
      this.calm = now + CALM
      this.focus.forget()
    } else {
      hands.lean(0, 0)
      this.work(now, pad, pressed, fresh)
    }
    if (pressed[MENU]) game.pause()
    else if (pressed[VIEW]) game.settings()
  }

  /** If the keyboard can't load, the field is sent as it is. */
  private async type(field: HTMLInputElement) {
    this.typing = true
    const done = await load().then((it) => it.openKeyboard(field)).catch(() => true)
    this.typing = false
    if (done) field.form?.requestSubmit()
  }

  /** Work the menus. `fresh`: something else was in use so far, and the first press only shows where the focus is. */
  private work(now: number, { gamepad, moved }: Read, pressed: readonly boolean[], fresh: boolean) {
    const { focus, game } = this
    const { confirm, back } = buttonsOf(gamepad.id)
    focus.keep()
    if (!fresh) {
      if (moved) focus.go(moved)
      if (pressed[back]) game.back()
      else if (pressed[confirm] && now >= this.calm) {
        const el = document.activeElement
        if (el instanceof HTMLInputElement && el.type !== 'range') void this.type(el)
        else focus.press()
      }
      if (pressed[TOP]) game.details()
      if (pressed[MENU]) game.menu()
    }
    const scroll = steer(gamepad.axes[3] ?? 0)
    if (scroll) document.getElementById('sheet')!.scrollTop += scroll * 16
    if (!game.playing()) focus.keep()
  }
}

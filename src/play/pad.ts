import { BUTTON, openPads, type Pad as Read } from 'stubworks/pad'
import { Focus } from './focus'
import type { Hands } from './hands'
import { fromStudio } from '../net/studio'

const { bottom: BOTTOM, right: RIGHT, top: TOP, view: VIEW, menu: MENU } = BUTTON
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
const NINTENDOS = /057e|nintendo|joy-con|^pro controller/i
/** Nintendo confirms with the button on the right and goes back with the one at the bottom. Everybody else has it the other way round. */
export const buttonsOf = (id: string) => (NINTENDOS.test(id) ? { select: RIGHT, back: BOTTOM } : { select: BOTTOM, back: RIGHT })

const glyph = (label: string, inside: string) => `<svg class="glyph" viewBox="0 0 24 24" role="img" aria-label="${label} button">${inside}</svg>`
const key = (inside: string) => `<circle class="key" cx="12" cy="12" r="11"/>${inside}`
const letter = (text: string, color = '#fff') => glyph(text, key(`<text x="12" y="17.200" fill="${color}">${text}</text>`))
const shape = (name: string, color: string, draw: string) => glyph(name, key(`<g stroke="${color}">${draw}</g>`))
/** A word that is on the controller next to a small button. */
const word = (name: string) => `<span class="glyph word" role="img" aria-label="${name} button">${name}</span>`
const LINES = '<path d="M7 8.500h10M7 12h10M7 15.500h10"/>'
const PILL = '<rect class="key" x="1" y="5" width="22" height="14" rx="7"/>'

type Look = Record<number, string>
const XBOX: Look = {
  0: letter('A', '#7ddc5a'), 1: letter('B', '#ff7468'), 2: letter('X', '#6db4ff'), 3: letter('Y', '#ffd34d'),
  [VIEW]: glyph('View', key('<path d="M9.500 9V6.500h8v6.500H15M6.500 10.500h8V17h-8z"/>')), [MENU]: glyph('Menu', key(LINES)),
}
const NINTENDO: Look = { 0: letter('B'), 1: letter('A'), 2: letter('Y'), 3: letter('X'), [VIEW]: glyph('Minus', key('<path class="bold" d="M7 12h10"/>')), [MENU]: glyph('Plus', key('<path class="bold" d="M7 12h10M12 7v10"/>')) }
const SONY: Look = {
  0: shape('Cross', '#8fb8ff', '<path d="M7.500 7.500l9 9M16.500 7.500l-9 9"/>'), 1: shape('Circle', '#ff8078', '<circle cx="12" cy="12" r="5.200"/>'),
  2: shape('Square', '#f0a0dc', '<path d="M7.500 7.500h9v9h-9z"/>'), 3: shape('Triangle', '#6fe0bd', '<path d="M12 6.300l5.600 9.700H6.400z"/>'),
  [VIEW]: glyph('Create', `${PILL}<path d="M12 8.500v7M7.500 9.500l2 5.500M16.500 9.500l-2 5.500"/>`), [MENU]: glyph('Options', PILL + LINES),
}
/** Where a button is, for controllers that nobody knows what is on. */
const PLACES: Look = {
  ...Object.fromEntries(['Bottom', 'Right', 'Left', 'Top'].map((name, button) => [button, glyph(name, [[12, 19], [19, 12], [5, 12], [12, 5]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3.600"${i === button ? ' class="on"' : ''}/>`).join(''))])),
  ...Object.fromEntries(['Left middle', 'Right middle'].map((name, n) => [n ? MENU : VIEW, glyph(name, [0, 1].map((i) => `<rect x="${2 + i * 11}" y="8.500" width="9" height="7" rx="3.500"${i === n ? ' class="on"' : ''}/>`).join(''))])),
}
/** What is on the buttons of a controller, by its number in the standard mapping. A single Joy-Con is held on its side, where its letters are elsewhere. */
export function lookOf(id: string): Look {
  if (/057e.*200[67]|joy-con \((l|r)\)/i.test(id)) return PLACES
  if (NINTENDOS.test(id)) return NINTENDO
  if (/054c.*0268|playstation\(r\)3/i.test(id)) return { ...SONY, [VIEW]: word('Select'), [MENU]: word('Start') }
  if (/054c.*(05c4|09cc)|dualshock/i.test(id)) return { ...SONY, [VIEW]: word('Share'), [MENU]: word('Options') }
  if (/054c|playstation|dualsense/i.test(id)) return SONY
  return /045e|xbox|xinput/i.test(id) ? XBOX : PLACES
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
    const { select, back } = buttonsOf(id)
    const look = lookOf(id)
    return {
      pad: [['Move', 'Left stick or d-pad'], ['Boost', `${look[BOTTOM]} or shoulder button`], ['Pause', look[MENU]], ['Settings', look[VIEW]]],
      menu: [['Select', look[select]], ['Back', look[back]], ['Details', look[TOP]]],
      home: ['Settings', look[MENU]],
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
    const { select, back } = buttonsOf(gamepad.id)
    focus.keep()
    if (!fresh) {
      if (moved) focus.go(moved)
      if (pressed[back]) game.back()
      else if (pressed[select] && now >= this.calm) {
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

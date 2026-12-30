import { Focus, type Way } from './focus'
import type { Hands } from './hands'
import { fromStudio } from '../net/studio'

/** The buttons of the standard mapping, by where they are: the four on the right, those on the shoulders, the two in the middle and the d-pad. */
const BOTTOM = 0, RIGHT = 1, TOP = 3, SHOULDERS = [4, 5, 6, 7], VIEW = 8, MENU = 9, DPAD: Record<Way, number> = { up: 12, down: 13, left: 14, right: 15 }

/** A stick at rest is never quite in the middle, and few reach the very end. */
const REST = 0.18, FULL = 0.92
/** How far a stick has to go to count as used, or to move the focus. */
const PUSH = 0.5
/** Milliseconds until a direction that is held moves the focus again, and from then on. */
const FIRST = 400, AGAIN = 110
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
  settings: () => void
  /** Open or close the details of what has the focus. */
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

interface State { down: boolean[]; x: number; y: number }

/** A controller: it steers through the player's hands like a key does, and works the menus. */
export class Pad {
  /** The one in use has been unplugged, and nothing was played since. */
  lost = false
  readonly focus = new Focus()
  /** What every controller looked like a frame ago. */
  private was = new Map<number, State>()
  private used: Gamepad | null = null
  private way: Way | null = null
  /** When the direction that is held counts again. */
  private again = 0
  /** When something can be selected. */
  private calm = 0
  /** The keyboard has the controller. */
  private typing = false

  constructor(private hands: Hands, private game: Game) {
    addEventListener('gamepadconnected', () => void load().catch(() => {}))
  }

  /** What to press, for the lists of controls: in a match and in menus. */
  controls(): Record<'pad' | 'menu', [what: string, how: string][]> {
    const id = this.used?.id ?? ''
    const { select, back } = buttonsOf(id)
    const look = lookOf(id)
    return {
      pad: [['Move', 'Left stick or d-pad'], ['Boost', `${look[BOTTOM]} or shoulder button`], ['Pause', look[MENU]], ['Settings', look[VIEW]]],
      menu: [['Select', look[select]], ['Back', look[back]], ['Details', look[TOP]]],
    }
  }
  /** Some controller can vibrate, as far as the browser knows. */
  get rumbles() { return pads().some((pad) => pad.vibrationActuator) }
  rumble() {
    if (this.hands.means === 'pad') void this.used?.vibrationActuator?.playEffect('dual-rumble', { duration: 60, strongMagnitude: 0.2, weakMagnitude: 0.45 }).catch(() => {})
  }

  /** Once per frame. Browsers tell nothing about a controller unless they are asked. */
  poll(now: number) {
    if (this.typing) return
    const { hands, game } = this
    const all = pads()
    const seen = document.hasFocus()
    const fresh = hands.means !== 'pad'
    const playing = game.playing()
    if (playing) this.lost = false
    let pressed: boolean[] = []
    for (const pad of all) {
      const state = { down: pad.buttons.map((b) => b.value > 0.5), x: pad.axes[0], y: pad.axes[1] }
      const old = this.was.get(pad.index)
      this.was.set(pad.index, state)
      const edges = state.down.map((down, i) => down && !!old && !old.down[i])
      const push = ({ x, y }: State) => Math.hypot(x, y) > PUSH
      // Browsers show a controller only once a button is pressed. That press just says that it is there.
      if (!seen || !(edges.includes(true) || (push(state) && !(old && push(old))) || (!old && state.down.includes(true)))) continue
      pressed = edges
      const other = this.used?.id !== pad.id
      this.used = pad
      this.lost = false
      if (fresh) hands.use('pad')
      else if (other) hands.onChange()
    }
    for (const index of this.was.keys()) if (!all.some((pad) => pad.index === index)) this.was.delete(index)

    if (hands.means !== 'pad') return
    const pad = all.find(({ index }) => index === this.used?.index)
    if (!pad) {
      this.used = null
      this.lost = playing
      hands.rely()
      return game.lost()
    }
    this.used = pad
    const { down, x, y } = this.was.get(pad.index)!
    const upright = game.upright()
    if (!seen) return hands.lean(0, 0)
    if (playing) {
      const [less, more] = upright ? [DPAD.left, DPAD.right] : [DPAD.up, DPAD.down]
      hands.lean(Number(down[more]) - Number(down[less]), steer(upright ? x : y))
      if (pressed[BOTTOM] || SHOULDERS.some((b) => pressed[b])) hands.boost()
      // A direction that is still held when the match stops moves nothing.
      this.way = wayOf(down, x, y, this.way)
      this.again = Infinity
      this.calm = now + CALM
      this.focus.forget()
    } else {
      hands.lean(0, 0)
      this.work(now, pressed, fresh)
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
  private work(now: number, pressed: boolean[], fresh: boolean) {
    const { focus, used } = this
    const { down, x, y } = this.was.get(used!.index)!
    const { select, back } = buttonsOf(used!.id)
    focus.keep()
    const way = wayOf(down, x, y, this.way)
    if (way !== this.way || now >= this.again) {
      if (way && !fresh) focus.go(way)
      this.again = now + (way === this.way ? AGAIN : FIRST)
      this.way = way
    }
    if (pressed[back] && !fresh) this.game.back()
    else if (pressed[select] && !fresh && now >= this.calm) {
      const el = document.activeElement
      if (el instanceof HTMLInputElement && el.type !== 'range') void this.type(el)
      else focus.press()
    }
    if (pressed[TOP] && !fresh) this.game.details()
    const scroll = steer(used!.axes[3] ?? 0)
    if (scroll) document.getElementById('sheet')!.scrollTop += scroll * 16
    if (!this.game.playing()) focus.keep()
  }
}

/** Only those whose buttons are known to be where they should be. */
const pads = () => [...(navigator.getGamepads?.() ?? [])].filter((pad): pad is Gamepad => !!pad?.connected && pad.mapping === 'standard')

/** Where the d-pad or the left stick points. A stick keeps its direction until it is almost back. */
function wayOf(down: boolean[], x: number, y: number, was: Way | null): Way | null {
  const pressed = (Object.keys(DPAD) as Way[]).find((way) => down[DPAD[way]])
  if (pressed) return pressed
  if (Math.hypot(x, y) < (was ? PUSH * 0.7 : PUSH)) return null
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down'
}

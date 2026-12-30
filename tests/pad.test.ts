import { describe, expect, it, vi } from 'vitest'
import { Match, TICK, WALK } from '../src/core/sim'
import { next, type Way } from '../src/play/focus'
import { Hands } from '../src/play/hands'
import { buttonsOf, lookOf, Pad, steer } from '../src/play/pad'

vi.stubGlobal('matchMedia', () => ({ matches: false }))
vi.stubGlobal('addEventListener', () => {})

/** How far a paddle gets in 12 ticks while a player does something. */
function moved(play: (hands: Hands) => void, custom = '') {
  const match = new Match(1, { custom })
  const hands = new Hands({ addEventListener() {} } as unknown as HTMLElement, () => 0, () => true)
  play(hands)
  for (let i = 0; i < 12; i++) match.step(hands.read(match), { to: 0, boost: false })
  return match.p[0].y
}

describe('a stick', () => {
  it('rests in the middle, is slow near it and reaches full speed before the end', () => {
    expect(steer(0.15)).toBe(0)
    expect(steer(-0.95)).toBe(-1)
    expect(steer(0.5)).toBeGreaterThan(0.1)
    expect(steer(0.5)).toBeLessThan(0.4)
    expect(steer(-0.5)).toBe(-steer(0.5))
  })
  it.each([0.05, 0.3, 0.8])('moves the paddle at %f of its speed', (lean) => {
    for (const [custom, speed] of [['', 1], ['paddle:200', 2]] as const) expect(Math.abs(moved((hands) => hands.lean(0, lean), custom) - lean * WALK * speed * TICK * 12)).toBeLessThan(0.001)
  })
  it('is no faster than a key at its end, nor in a boost', () => {
    const key = (hands: Hands) => void hands.key('ArrowDown', true)
    const stick = (lean: number) => (hands: Hands) => hands.lean(0, lean)
    expect(moved(stick(1))).toBe(moved(key))
    expect(moved((hands) => { stick(0.3)(hands); hands.boost() })).toBe(moved((hands) => { key(hands); hands.boost() }))
  })
})

describe('a mouse that the paddle does not follow', () => {
  /** What a player gets at the end of all this, with a mouse that points at 0.3. */
  function played(act: (hands: Hands, mouse: (type: string) => void) => void) {
    const heard: [string, (e: object) => void][] = []
    const listen = (type: string, f: (e: object) => void) => void heard.push([type, f])
    vi.stubGlobal('addEventListener', listen)
    const hands = new Hands({ addEventListener: listen } as unknown as HTMLElement, () => 0.3, () => true)
    vi.stubGlobal('addEventListener', () => {})
    act(hands, (type) => { for (const [t, f] of heard) if (t === type) f({ pointerType: 'mouse', type, movementX: 9, movementY: 9, clientX: 0, clientY: 0, preventDefault() {} }) })
    return { ...hands.read(new Match(1)), means: hands.means }
  }
  it('only boosts with it', () => {
    const both = (_: Hands, mouse: (type: string) => void) => { mouse('pointermove'); mouse('pointerdown') }
    expect(played(both)).toEqual({ to: 300, boost: true, means: 'mouse' })
    expect(played((hands, mouse) => { hands.follow(false); both(hands, mouse) })).toEqual({ to: 0, boost: true, means: 'mouse' })
  })
  it.each(['keys', 'pad'] as const)('goes on with %s', (means) => {
    expect(played((hands, mouse) => { hands.follow(false); hands.use(means); mouse('pointermove'); mouse('pointerdown') })).toEqual({ to: 0, boost: true, means })
  })
  it('drops where the mouse was', () => {
    expect(played((hands, mouse) => { mouse('pointermove'); hands.follow(false) }).to).toBe(0)
  })
})

describe('a controller', () => {
  const NINTENDO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'
  /** Connects one with its bottom button held, lets go of it, and then shows what each step does. */
  function plugged({ id = '', mapping = 'standard', playing = false } = {}) {
    const did: string[] = []
    const heard: (() => void)[] = []
    const state = { focused: true }
    const gamepad = { id, mapping, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }
    vi.stubGlobal('window', { addEventListener: (type: string, f: () => void) => { if (type === 'gamepadconnected') heard.push(f) } })
    vi.stubGlobal('navigator', { getGamepads: () => (heard.length ? [gamepad] : []) })
    vi.stubGlobal('HTMLInputElement', class {})
    vi.stubGlobal('document', { activeElement: null, hasFocus: () => state.focused })
    const hands = new Hands({ addEventListener() {} } as unknown as HTMLElement, () => 0, () => playing)
    hands.boost = () => void did.push('boost')
    const say = (what: string) => () => void did.push(what)
    const pad = new Pad(hands, { playing: () => playing, upright: () => false, back: say('back'), pause: say('pause'), menu: say('menu'), settings: say('settings'), details: say('details'), lost: say('lost') })
    Object.assign(pad.focus, { keep() {}, forget() {}, press: say('select'), go: (way: Way) => void did.push(way) })
    let now = 0
    const step = (held: Record<number, number> = {}) => {
      gamepad.buttons = gamepad.buttons.map((_, i) => ({ pressed: (held[i] ?? 0) > 0.1, value: held[i] ?? 0 }))
      pad.poll((now += 1000))
      return did.splice(0)
    }
    for (const connect of heard) connect()
    const woke = step({ 0: 1 })
    step()
    return { step, woke, state, hands, gamepad }
  }
  it('only wakes at its first press', () => {
    const { step, woke, hands } = plugged()
    expect(woke).toEqual([])
    expect(hands.means).toBe('pad')
    expect(step({ 0: 1 })).toEqual(['select'])
  })
  it('does nothing while another window has the focus', () => {
    const { step, state } = plugged({ playing: true })
    state.focused = false
    expect(step({ 0: 1 })).toEqual([])
    state.focused = true
    expect(step({ 0: 1 })).toEqual([])
    step()
    expect(step({ 0: 1 })).toEqual(['boost'])
  })
  it('boosts once a trigger is pulled halfway', () => {
    const { step } = plugged({ playing: true })
    expect(step({ 7: 0.4 })).toEqual([])
    expect(step({ 7: 0.6 })).toEqual(['boost'])
  })
  it.each([['', 'select', 'back'], [NINTENDO, 'back', 'select']])('%s confirms and goes back with the usual buttons', (id, bottom, right) => {
    const { step } = plugged({ id })
    expect(step({ 0: 1 })).toEqual([bottom])
    expect(step({ 1: 1 })).toEqual([right])
  })
  it('opens the settings with Start in a menu, once it is awake', () => {
    const { step, hands } = plugged()
    hands.use('mouse')
    expect(step({ 9: 1 })).not.toContain('menu')
    step()
    expect(step({ 9: 1 })).toContain('menu')
  })
  it('is left out if its buttons may be elsewhere', () => {
    expect(plugged({ mapping: '' }).hands.means).toBe('mouse')
  })
  it('pauses the match when it is gone', () => {
    const { step, gamepad } = plugged({ playing: true })
    gamepad.connected = false
    expect(step()).toEqual(['lost'])
  })
})

describe('the focus', () => {
  const box = (left: number, top: number, width = 100) => ({ left, top, right: left + width, bottom: top + 40 })
  // A line of three, a wide one and a line of two.
  const boxes = [box(0, 0), box(110, 0), box(220, 0), box(0, 50, 320), box(0, 100), box(220, 100)]
  it.each<[Way, number, number]>([
    ['right', 0, 1], ['right', 2, 3], ['right', 5, 0], ['left', 0, 5],
    ['down', 2, 3], ['down', 3, 4], ['up', 5, 3], ['up', 3, 0], ['down', 5, 2], ['up', 0, 4],
  ])('goes %s from %i to %i', (way, from, to) => expect(next(boxes, from, way)).toBe(to))
  it('does not mix a row with what sticks to the bottom of the screen above it', () => {
    expect(next([box(0, 0), box(110, 0), box(0, 10, 320)], 0, 'down')).toBe(2)
  })
})

describe('the buttons that are shown', () => {
  /** What the bottom, right, left, top and the two middle buttons are called. */
  const names = (id: string) => [0, 1, 2, 3, 8, 9].map((button) => lookOf(id)[button].match(/aria-label="(.+?) button"/)![1])
  it.each([
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'A B X Y View Menu'],
    ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'A B X Y View Menu'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'Cross Circle Square Triangle Create Options'],
    ['054c-09cc-Wireless Controller', 'Cross Circle Square Triangle Share Options'],
    ['PLAYSTATION(R)3 Controller (STANDARD GAMEPAD Vendor: 054c Product: 0268)', 'Cross Circle Square Triangle Select Start'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'B A Y X Minus Plus'],
    ['Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)', 'Bottom,Right,Left,Top,Left middle,Right middle'],
    ['USB Gamepad (STANDARD GAMEPAD Vendor: 0079 Product: 0011)', 'Bottom,Right,Left,Top,Left middle,Right middle'],
  ])('are those of %s', (id, all) => expect(names(id)).toEqual(all.split(all.includes(',') ? ',' : ' ')))
  it('confirm with A on a Nintendo controller, where it is on the right', () => {
    const id = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'
    expect(lookOf(id)[buttonsOf(id).select]).toContain('"A button"')
  })
})

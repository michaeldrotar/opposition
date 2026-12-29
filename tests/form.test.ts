import { describe, expect, it } from 'vitest'
import { sameCourt, press } from '../src/play/rules'

/** The rules after these buttons, one after the other. */
const after = (text: string, ...buttons: string[]) => buttons.reduce((rules, button) => press(button, rules), text)

describe('the buttons that set the rules', () => {
  it('choose a value, and the default leaves no trace', () => {
    expect(after('', 'set:ball:165', 'set:size:60')).toBe('ball:165, size:60')
    expect(after('ball:165, size:60', 'set:ball:normal')).toBe('size:60')
    expect(after('points:9, ball:165, stars:twin, event:snow', 'reset:')).toBe('')
  })
  it('switch an anomaly or a power-up on and off', () => {
    expect(after('', 'anomaly:wells', 'anomaly:night', 'anomaly:wells')).toBe('light:ball')
    expect(after('', 'kind:veil', 'kind:split', 'kind:veil')).toBe('split:off')
  })
  it('do nothing for what needs power-ups while there are none, and remember what was left out', () => {
    expect(after('powerups:off, veil:off', 'kind:veil', 'kind:split', 'anomaly:net')).toBe('powerups:off, veil:off')
    expect(after('powerups:off, veil:off', 'set:powerups:often')).toBe('powerups:often, veil:off')
  })
  it('bring all power-ups back once every one was left out', () => {
    const none = after('', 'kind:quicken', 'kind:split', 'kind:charge', 'kind:lantern', 'kind:well', 'kind:veil')
    expect(after(none, 'set:powerups:rare')).toBe('powerups:rare')
  })
  it('take off what a holiday adds, and leave the rest of its rules', () => {
    expect(after('light:ball, event:midnight', 'set:event:normal')).toBe('light:ball')
  })
})

it('the match behind the screen can go on unless something came to the court or left it', () => {
  expect(sameCourt('stars:twin', 'points:9, ball:60, paddle:800, size:60, stamina:off, bursts:3, stars:twin')).toBe(true)
  for (const other of ['', 'stars:twin, spin:wild', 'powerups:often, stars:twin', 'stars:twin, event:snow']) expect(sameCourt('stars:twin', other)).toBe(false)
})

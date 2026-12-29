import { describe, expect, it } from 'vitest'
import { sameCourt, press } from '../src/play/rules'

/** The rules after these buttons, one after the other. */
const after = (text: string, ...buttons: string[]) => buttons.reduce((rules, button) => press(button, rules), text)

describe('the buttons that set the rules', () => {
  it('choose a value, and the default leaves no trace', () => {
    expect(after('', 'set:ball:165', 'set:size:60')).toBe('ball:165, size:60')
    expect(after('ball:165, size:60', 'set:ball:normal')).toBe('size:60')
    expect(after('points:9, ball:165, stars:twin', 'reset:')).toBe('')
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
  it('bring one group back to its default and leave the rest', () => {
    const rules = 'ball:165, spin:wild, powerups:often, veil:off, stars:twin'
    expect(after(rules, 'reset:anomalies')).toBe('ball:165, powerups:often, veil:off')
    expect(after(rules, 'reset:kinds')).toBe('ball:165, spin:wild, powerups:often, stars:twin')
  })
})

it('the match behind the screen can go on unless something came to the court or left it', () => {
  expect(sameCourt('stars:twin', 'points:9, ball:60, paddle:200, size:60, stamina:off, boosts:3, stars:twin')).toBe(true)
  for (const other of ['', 'stars:twin, spin:wild', 'powerups:often, stars:twin']) expect(sameCourt('stars:twin', other)).toBe(false)
})

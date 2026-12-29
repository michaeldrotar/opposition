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
  it('switch an anomaly on and off', () => {
    expect(after('', 'anomaly:wells', 'anomaly:night', 'anomaly:wells')).toBe('light:ball')
  })
  it('do nothing for what needs power-ups while there are none', () => {
    expect(after('powerups:off', 'anomaly:net')).toBe('powerups:off')
  })
  it('bring the anomalies back to their default and leave the rest', () => {
    expect(after('ball:165, spin:wild, powerups:half, stars:twin', 'reset:anomalies')).toBe('ball:165, powerups:half')
  })
})

it('the match behind the screen can go on unless something came to the court or left it', () => {
  expect(sameCourt('stars:twin', 'points:9, ball:60, paddle:200, size:60, stamina:off, boosts:3, stars:twin')).toBe(true)
  for (const other of ['', 'stars:twin, spin:wild', 'powerups:double, stars:twin']) expect(sameCourt('stars:twin', other)).toBe(false)
})

import { afterEach, expect, it, vi } from 'vitest'
import { endOf } from '../src/core/ends'

/** By the clock of a player there, with plain spaces. */
const seen = (zone: string, ends: string, day?: Intl.DateTimeFormatOptions) => {
  vi.stubEnv('TZ', zone)
  return endOf(Date.parse(ends), day).replace(/\s/g, ' ')
}
afterEach(() => { vi.unstubAllEnvs() })

it.each([
  ['America/New_York', 'January 4 at 7:00 AM'],
  ['Pacific/Honolulu', 'January 4 at 2:00 AM'],
  ['Asia/Kolkata', 'January 4 at 5:30 PM'],
  ['Pacific/Auckland', 'January 5 at 1:00 AM'],
])('says when a holiday ends by the clock in %s', (zone, text) => {
  expect(seen(zone, '2027-01-04T12:00Z')).toBe(text)
})
it('says when a week ends', () => {
  expect(seen('America/New_York', '2027-01-03T00:00Z', { weekday: 'long' })).toBe('Saturday at 7:00 PM')
})
it('names no day that begins as it ends', () => {
  expect(seen('Pacific/Fiji', '2027-01-04T12:00Z')).toBe('January 4 at 11:59 PM')
  expect(seen('Europe/London', '2027-01-03T00:00Z', { weekday: 'long' })).toBe('Saturday at 11:59 PM')
})

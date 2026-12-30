import { expect, it } from 'vitest'
import { changesOf } from '../src/core/custom'
import { icons, parts } from '../src/play/tags'

/** What a screen reader says for each icon, row by row. */
const rows = (custom: string) => parts(changesOf(custom), 'game').rows.split('role="group"').slice(1).map((row) => [...row.matchAll(/role="img" aria-label="([^"]+)"/g)].map(([, label]) => label))
const names = (custom: string) => rows(custom).map((row) => row.map((label) => label.split('.')[0]))

it('shows the rules of the game on one row and the anomalies on the next, always in the same order', () => {
  expect(names('stars:twin, boosts:0, light:ball, points:9')).toEqual([['First to 9', 'No boosts'], ['Twin wells', 'Long night']])
})
it('leaves out a row without any', () => {
  expect([names('ball:135'), names('stars:twin'), icons(changesOf(''), 'game')]).toEqual([[['Fast ball']], [['Twin wells']], ''])
})
it('lists the same names and texts in the details, which are closed at first', () => {
  const { rows: top, details } = parts(changesOf('stars:twin, points:9, boosts:0'), 'game')
  const listed = [...details.matchAll(/<b>([^<]+)<\/b>(?: <small>([^<]+)<\/small>)?/g)].map(([, name, about]) => (about ? `${name}. ${about}` : `${name}.`))
  expect(listed).toEqual(rows('stars:twin, points:9, boosts:0').flat())
  expect(listed[0]).toBe('First to 9.')
  expect(top).toContain('aria-expanded="false"')
  expect(details).toContain('hidden')
})

import { expect, it } from 'vitest'
import { changesOf } from '../src/core/custom'
import { icons } from '../src/play/tags'

/** The names on each row. */
const rows = (custom: string) => icons(changesOf(custom)).split('role="group"').slice(1).map((row) => [...row.matchAll(/data-name="([^"]+)"/g)].map(([, name]) => name))

it('shows the rules of the game on one row and the anomalies on the next, always in the same order', () => {
  expect(rows('stars:twin, boosts:0, light:ball, points:9')).toEqual([['First to 9', 'No boosts'], ['Twin wells', 'Long night']])
})
it('leaves out a row without any', () => {
  expect([rows('ball:135'), rows('stars:twin'), rows('')]).toEqual([[['Fast ball']], [['Twin wells']], []])
})

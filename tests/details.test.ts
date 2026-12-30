import { expect, it } from 'vitest'
import { selected } from '../src/play/details'

const cards = [{ id: 'a', used: false }, { id: 'b', used: true }, { id: 'c', used: false }]

it('selects the card that somebody chose, or else the one in use', () => {
  expect(['c', '', 'gone'].map((chosen) => selected(cards, chosen)?.id)).toEqual(['c', 'b', 'b'])
})
it('selects none if the chosen card is gone and none is in use', () => {
  expect(selected(cards.slice(2), 'a')).toBeUndefined()
})

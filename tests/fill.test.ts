import { expect, it } from 'vitest'
import { fill } from '../src/site/fill'

it('pages get the words for the AIs, and none that nobody knows', () => {
  expect(fill('{{First}} beats {{many}} bots, from {{first}} to {{last}}, and {{star}}.')).toBe('Newcomer beats seven bots, from newcomer to grandmaster, and Vega.')
  expect(() => fill('{{nobody}}')).toThrow('nobody')
})

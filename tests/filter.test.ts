import { describe, expect, it } from 'vitest'
import type { Option } from '../src/core/custom'
import { fits, sift, siftedBy } from '../src/play/filter'

const after = (...picked: [Option, string][]) => picked.reduce((filter, [key, value]) => sift(filter, key, value), '')

describe('the filter of the open games', () => {
  it('takes one value for each option, and gives it up when it is picked again', () => {
    expect(after(['stars', 'twin'], ['points', '9'], ['points', '3'])).toBe('points:3, stars:twin')
    expect(after(['stars', 'twin'], ['points', '9'], ['stars', 'twin'])).toBe('points:9')
  })
  it('shows only games that have all of it, whatever else they have', () => {
    const filter = after(['points', '9'], ['stars', 'twin'])
    expect(['points:9, ball:135, stars:twin', 'points:9', 'stars:twin', ''].map((custom) => fits(custom, filter))).toEqual([true, false, false, false])
    expect(fits('ball:60', '')).toBe(true)
  })
  it('can ask for a default', () => {
    const filter = after(['ball', 'normal'])
    expect([fits('points:9', filter), fits('ball:60', filter)]).toEqual([true, false])
    expect(siftedBy(filter).map(({ name }) => name)).toEqual(['Ball speed: normal'])
  })
  it('does not ask for what no game can have', () => {
    expect(fits('powerups:off', after(['powerups', 'off'], ['net', 'drifts']))).toBe(true)
  })
})

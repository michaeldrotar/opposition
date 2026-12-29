import { describe, expect, it } from 'vitest'
import { PARTS, spans } from '../src/site/spans'

/** The lines that a grid makes of them, each as the parts that are taken. */
const lines = (widths: number[], columns: number) => {
  const all = [0]
  for (const w of widths) all[all.length - 1] + w > columns * PARTS ? all.push(w) : (all[all.length - 1] += w)
  return all
}
describe('the tiles of the calendar', () => {
  it('fill a line that the next one is too wide for', () => {
    expect(spans([1, 1, 1, 2, 1], 4)).toEqual([16, 16, 16, 24, 12])
    expect(spans([2, 1, 1, 2], 5)).toEqual([28, 16, 16, 24])
  })
  it.each([4, 5])('leave no hole in %i columns, wherever the wide ones are', (columns) => {
    for (let first = 0; first < 24; first++) {
      const sizes = Array.from({ length: 52 }, (_, i) => ((i + first) % 11 === 0 ? 2 : 1))
      const all = lines(spans(sizes, columns), columns)
      expect(all.slice(0, -1).every((taken) => taken === columns * PARTS)).toBe(true)
    }
  })
})

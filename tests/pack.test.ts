import { describe, expect, it } from 'vitest'
import { startOf, weekOf } from '../src/core/weekly'
import { calendarFrom, isBig, pack, ROWS } from '../src/site/pack'

/** The grid as it looks, with a letter for each tile. */
const drawn = (big: boolean[]) => {
  const rows: string[][] = Array.from({ length: ROWS }, () => [])
  pack(big).spots.forEach(({ column, row }, i) => {
    for (const c of big[i] ? [0, 1] : [0]) for (const r of big[i] ? [0, 1] : [0]) rows[row + r][column + c] = String.fromCharCode(97 + i)
  })
  return rows.map((row) => Array.from(row, (tile) => tile ?? '.').join(''))
}
const [o, X] = [false, true]
describe('the tiles of the calendar', () => {
  it('go down the columns, around the big ones', () => {
    expect(drawn([X, o, o, o, o, o])).toEqual(['aad', 'aae', 'bcf'])
    expect(drawn([o, X, o, o, o, o])).toEqual(['acd', 'bbe', 'bbf'])
  })
  it('change places with a big one that would leave a hole', () => {
    expect(drawn([o, o, X, o, o, o])).toEqual(['abd', 'cce', 'ccf'])
  })
  it('leave no hole in a year, whichever week it begins with, and none is far from its place', () => {
    const now = weekOf(Date.UTC(2027, 0, 4))
    for (let first = now; first < now + 5 * 52; first++) {
      const weeks = calendarFrom(first)
      const { spots, full } = pack(weeks.map((week) => isBig(week, first)))
      expect(full, new Date(startOf(first)).toISOString()).toBe(true)
      expect(weeks.length).toBeGreaterThanOrEqual(51)
      const order = weeks.map((_, i) => i).sort((a, b) => spots[a].column - spots[b].column || spots[a].row - spots[b].row)
      // As far as when this week and the next two are large.
      order.forEach((i, place) => expect(Math.abs(i - place), `week ${i} from ${first}`).toBeLessThanOrEqual(4))
    }
  })
})

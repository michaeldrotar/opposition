import { holidayIn } from '../core/weekly'

/** How many tiles are on top of each other. */
export const ROWS = 3
export interface Spot { column: number; row: number }

/**
 * Where each tile goes in a grid that is read column by column. A `big` one takes two rows
 * of two columns. Where only one row is left for it, it changes places with the tile before
 * it, so that nothing has to come from further on to fill the hole.
 */
export function pack(big: boolean[]) {
  const spots: Spot[] = []
  const taken = new Set<number>()
  const cells = ({ column, row }: Spot, size: number) => Array.from({ length: size * size }, (_, i) => (column + Math.floor(i / size)) * ROWS + row + (i % size))
  const fits = (spot: Spot, size: number) => spot.row + size <= ROWS && cells(spot, size).every((cell) => !taken.has(cell))
  const put = (spot: Spot, size: number) => { spots.push(spot); for (const cell of cells(spot, size)) taken.add(cell) }
  const first = (size: number) => {
    for (let i = 0; ; i++) {
      const spot = { column: Math.floor(i / ROWS), row: i % ROWS }
      if (fits(spot, size)) return spot
    }
  }
  big.forEach((is, i) => {
    const last = spots[i - 1]
    if (is && last?.row === ROWS - 2 && !big[i - 1]) {
      taken.delete(cells(last, 1)[0])
      if (fits(last, 2)) {
        spots.pop()
        const after = { column: last.column + 1, row: 0 }
        put(after, 1)
        return put(last, 2)
      }
      taken.add(cells(last, 1)[0])
    }
    put(first(is ? 2 : 1), is ? 2 : 1)
  })
  /** Whether every column is full. */
  const full = taken.size === ROWS * (Math.max(-1, ...[...taken].map((cell) => Math.floor(cell / ROWS))) + 1)
  return { spots, full }
}

/** This week and the holidays are twice as large as the others. */
export const isBig = (week: number, now: number) => week === now || !!holidayIn(week)
/** The weeks of a year from this one on, a few more or one less, so that they fill the grid. */
export function calendarFrom(now: number) {
  const weeks = Array.from({ length: 54 }, (_, i) => now + i)
  return pack(weeks.map((week) => isBig(week, now))).full ? weeks : weeks.slice(0, 51)
}

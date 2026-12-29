export type Shape = 'large' | 'tall' | ''

/**
 * The shapes of the tiles in two rows, which are read column by column. A large one fills
 * two columns. Where only one tile is left for a column, it takes both rows, so that all
 * stay in their order and no hole is left.
 */
export function shapesOf(large: boolean[]) {
  let alone = false
  return large.map((is, i): Shape => {
    if (is) return 'large'
    alone = !alone
    if (!alone || (i + 1 < large.length && !large[i + 1])) return ''
    alone = false
    return 'tall'
  })
}

/** What a column is divided into, so that what is left of a line can be shared between one, two, three or four. */
export const PARTS = 12
/** How wide to make each of these, which take one or two columns, so that they keep their order and only the last line can have room left. */
export function spans(sizes: number[], columns: number) {
  const all: number[] = []
  let line: number[] = []
  const used = () => line.reduce((sum, size) => sum + size, 0)
  for (const size of sizes) {
    if (used() + size > columns) {
      const more = ((columns - used()) * PARTS) / line.length
      all.push(...line.map((one) => one * PARTS + more))
      line = []
    }
    line.push(size)
  }
  return [...all, ...line.map((one) => one * PARTS)]
}

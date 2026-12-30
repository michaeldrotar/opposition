/** Harvest: every rally ripens fruit on the court. The ball gathers what it flies through, and whoever wins the point gets all of it. */

/** `from` is the hit after which it began to grow, or 0 for the serve. */
export interface Fruit { x: number; y: number; kind: number; from: number }
/** How it can look. */
export const FRUITS = 5
/** Hits until it is ripe. */
const RIPE = 2
/** How close the middle of a ball comes to gather it. */
const REACH = 0.065
/** The most that grow at once, and that a ball carries. */
const MOST = 4
export const FULL = 4

/** How ripe it is, from 0 to 1. */
export const ripeness = ({ from }: Fruit, rally: number) => Math.min(1, (rally - from) / RIPE)
const near = (a: { x: number; y: number }, b: { x: number; y: number }, r: number) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) < r * r

/** Two more begin to grow, as far from one player as from the other. `way` is where the first serve went, so that both players of an online match agree on it. */
export function grow(crop: Fruit[], rally: number, way: 1 | -1, rnd: () => number): Fruit[] {
  if (crop.length > MOST - 2) return crop
  let [x, y] = [0, 0]
  // With some room between them.
  for (let i = 0; i < 9; i++) {
    x = (0.13 + 0.4 * rnd()) * way
    y = (0.07 + 0.37 * rnd()) * (rnd() < 0.5 ? 1 : -1)
    if (!crop.some((f) => near(f, { x, y }, 0.24))) break
  }
  const kind = Math.floor(rnd() * FRUITS)
  return [...crop, { x, y, kind, from: rally }, { x: -x, y: -y, kind: (kind + 1 + Math.floor(rnd() * (FRUITS - 1))) % FRUITS, from: rally }]
}
/** The ripe fruit that a ball with so much on it gathers here, if any. */
export const gathered = (crop: Fruit[], rally: number, load: number, ball: { x: number; y: number }) =>
  load < FULL ? crop.find((f) => ripeness(f, rally) === 1 && near(f, ball, REACH)) : undefined

/** How much a player who thinks ahead would like more fruit on a ball that carries `load`, or less if it is below 0. */
export function appetite(mine: number, theirs: number, target: number, load: number) {
  // This point already wins the match, or loses it anyway.
  if (mine + 1 + load >= target) return -0.3
  return theirs + 1 + load >= target ? 0.4 : 0.15
}
/** How much a shot gathers on this path, with the hit that sends it on its way as number `rally`. */
export function yieldOf(crop: Fruit[], rally: number, load: number, path: [number, number][]) {
  const left = [...crop]
  let n = 0
  for (const [x, y] of path) {
    const fruit = gathered(left, rally, load + n, { x, y })
    if (!fruit) continue
    left.splice(left.indexOf(fruit), 1)
    n++
  }
  return n
}

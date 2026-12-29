import { Bot, LEVELS } from './bots'
import { randoms, Tape } from './sim'

/**
 * The daily challenge: one match by the standard rules, the same for everybody on
 * that day. `day` counts as in `dayOf`.
 */

/** December 29, 2026. */
const FIRST = 20816
export const numberOf = (day: number) => day - FIRST + 1

/** Proxima on Monday, then a better rival every day, up to Alnitak on Sunday. */
export const levelOf = (day: number) => (day + 3) % LEVELS.length

/** An empty tape of the day's match, and the rival to play it against. */
export function challengeOf(day: number) {
  const rnd = randoms(day)
  const seed = () => Math.floor(rnd() * 2 ** 32) | 0
  return { tape: new Tape(seed(), { even: true }), bot: new Bot(LEVELS[levelOf(day)], 1, seed()) }
}

/** How a point went, and how many balls the player returned in it. */
export interface Point { won: boolean; returns: number }

export function pointsOf(tape: Tape) {
  const points: Point[] = []
  const match = tape.start()
  let returns = 0
  for (const inputs of tape.inputs) {
    match.step(...inputs)
    for (const e of match.events.splice(0)) {
      if (e.type === 'hit' && !e.who) returns++
      if (e.type !== 'point') continue
      points.push({ won: !e.who, returns })
      returns = 0
    }
  }
  return points
}

/** The most there is to score. */
export const TOP = 1000
/**
 * The average of what each point is worth. A point won is worth 1000, and 50 less for
 * every return after the first, but at least 600. A point lost is worth 80 for every
 * return, up to 400.
 */
export function scoreOf(points: Point[]) {
  const worth = ({ won, returns }: Point) => (won ? Math.max(600, Math.min(TOP, TOP + 50 - 50 * returns)) : Math.min(400, 80 * returns))
  return Math.round(points.reduce((sum, p) => sum + worth(p), 0) / points.length)
}

/** The score as people read it. */
export const scored = (points: Point[]) => scoreOf(points).toLocaleString('en-US')
/** Such as `7:3`. */
export const tally = (points: Point[]) => {
  const won = points.filter((p) => p.won).length
  return `${won}:${points.length - won}`
}

/** What a player sends to others. It doesn't say who the rival is or what comes when. */
export const messageOf = (day: number, points: Point[], link: string) =>
  [`Opposition daily challenge #${numberOf(day)}`, `${scored(points)} of 1,000 · ${tally(points)}`, points.map((p) => (p.won ? '🟦' : '🟧')).join(''), link].join('\n')

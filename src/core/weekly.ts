import { Bot, LEVELS } from './bots'
import { randoms, Tape } from './sim'
import { TWISTS } from './twists'

/**
 * The weekly challenge: one set of rules for everybody from Monday to Sunday, UTC, and
 * one match by them against an AI that is the same for everybody. The game server reads
 * the rules too, so nothing here may load `now.ts`.
 */

/** What finishing a match of a holiday week gives, to keep. */
export const COSMETICS = {
  firework: { name: 'Firework score burst', about: 'Fireworks go off when you score.' },
  corona: { name: 'Corona paddle', about: 'Your paddle burns like the edge of an eclipse.' },
  aurora: { name: 'Aurora trail', about: 'Your shots leave northern lights behind them.' },
  meteor: { name: 'Meteor ball', about: 'Your shots glow and throw sparks.' },
}
export type Cosmetic = keyof typeof COSMETICS

export interface Rule {
  name: string
  about: string
  /** The same on an upright screen, where the top is on the left. */
  tall?: string
  /** What it changes about the standard game. */
  custom: string
}
/** `date`: the day, as month × 100 + day, whose whole week it takes. */
export interface Holiday extends Rule { date: number; season: string; cosmetic: Cosmetic }

/** They take turns in this order. */
export const TURNS: Rule[] = [
  { name: 'Twin wells', about: 'Two dark stars bend every shot.', custom: 'stars:twin' },
  { name: 'Long night', about: 'Only the ball gives light.', custom: 'light:ball' },
  { name: 'Open sky', about: 'No walls. Out the top, in at the bottom.', tall: 'No walls. Out on the left, in on the right.', custom: 'walls:off' },
  { name: 'Meteor shower', about: 'Small balls rain in. Return what you can.', custom: 'points:11, meteors:on' },
  { name: 'Low gravity', about: 'Everything arcs.', custom: 'gravity:low' },
  { name: 'Heavy legs', about: 'Half the stamina, twice the bursts.', custom: 'stamina:half, burst:double' },
  { name: 'Snowball', about: 'The ball grows with every hit.', custom: 'growth:grows' },
  { name: 'Moving net', about: 'The centre line drifts, and power-ups go with it.', custom: 'net:drifts' },
]
/** They come back every year. A turn that falls into one of their weeks waits for the next. */
export const HOLIDAYS: Holiday[] = [
  { ...TWISTS.perseids, date: 812, season: 'Mid-August', cosmetic: 'meteor' },
  { ...TWISTS.eclipse, date: 1031, season: 'Halloween', cosmetic: 'corona' },
  { ...TWISTS.snow, date: 1225, season: 'Christmas', cosmetic: 'aurora' },
  { ...TWISTS.midnight, date: 101, season: 'New Year', cosmetic: 'firework' },
]

const DAY = 86_400_000
/** Weeks are counted from the Monday before 1970. */
export const weekOf = (time: number) => Math.floor((time / DAY + 3) / 7)
/** When a week begins, for everybody at once. */
export const startOf = (week: number) => (week * 7 - 3) * DAY

const holidayIn = (week: number) => {
  const dates = Array.from({ length: 7 }, (_, i) => { const day = new Date(startOf(week) + i * DAY); return (day.getUTCMonth() + 1) * 100 + day.getUTCDate() })
  return HOLIDAYS.find(({ date }) => dates.includes(date))
}
/** The first turn, on January 4, 2027. */
const FIRST = weekOf(Date.UTC(2027, 0, 4))
export function ruleOf(week: number): Rule | Holiday {
  const holiday = holidayIn(week)
  if (holiday) return holiday
  let turn = 0
  for (let w = FIRST; w < week; w++) if (!holidayIn(w)) turn++
  return TURNS[turn % TURNS.length]
}
/** Whose rules these are, if they belong to any week. */
export const ruleBy = (custom?: string): Rule | Holiday | undefined => [...HOLIDAYS, ...TURNS].find((rule) => rule.custom === custom)
export const rewardOf = (rule?: Rule | Holiday) => (rule && 'cosmetic' in rule ? rule.cosmetic : undefined)

/** Who everybody plays against. */
export const RIVAL = 3
/** An empty tape of the week's match, and its rival. */
export function challengeOf(week: number) {
  const rnd = randoms(week)
  const seed = () => Math.floor(rnd() * 2 ** 32) | 0
  return { tape: new Tape(seed(), { custom: ruleOf(week).custom, even: true }), bot: new Bot(LEVELS[RIVAL], 1, seed()) }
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

/** What a player sends to others. */
export const messageOf = (week: number, points: Point[], link: string) =>
  [`Opposition weekly challenge: ${ruleOf(week).name}`, `${scored(points)} of 1,000 · ${tally(points)}`, points.map((p) => (p.won ? '🟦' : '🟧')).join(''), link].join('\n')

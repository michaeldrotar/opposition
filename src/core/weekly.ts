import { describe, madeOf } from './custom'
import { ANOMALIES, type Anomaly } from './anomalies'

/**
 * The weekly challenge: one set of rules for everybody, for a week. The database picks it
 * from here when the week begins and keeps a copy, so any of these can change at any time.
 */

export interface Rule {
  name: string
  about: string
  /** The same on an upright screen, where the top is on the left. */
  tall?: string
  /** What it changes about the standard game. */
  custom: string
}
/** `began` tells it from the others. */
export interface Week extends Rule { began: number }

/** What a week is picked from. */
export const CHALLENGES: Rule[] = [
  { name: 'Binary stars', about: 'Every shot has to find its way past two dark stars.', custom: 'stars:twin' },
  { name: 'Moonwalk', about: 'Everything arcs, and two boosts let you leap after it.', custom: 'boosts:2, gravity:low' },
  { name: 'Supernova', about: 'Every hit makes the ball faster. Two boosts help you keep up.', custom: 'rally:fast, boosts:2' },
  { name: 'Shooting stars', about: 'Small balls rain through the dark.', custom: 'points:15, light:ball, meteors:on' },
  { name: 'Force field', about: 'A shield behind you stops one ball per point.', custom: 'shields:on' },
  { name: 'Wormhole', about: 'Wild curls leave on one side and come back on the other.', custom: 'spin:wild, walls:off' },
  { name: 'Tidal drift', about: 'Power-ups everywhere, and the centre line carries them away.', custom: 'points:9, powerups:double, net:drifts' },
  { name: 'Nebula', about: 'Drifting clouds slow down any ball inside them.', custom: 'zones:slow' },
  { name: 'Black hole', about: 'Two dark stars, and no light but the ball.', custom: 'stars:twin, light:ball' },
  { name: 'Great red spot', about: 'A storm wanders over the court and throws the ball off its path.', custom: 'twister:on' },
  { name: 'Moonfall', about: 'Small balls arc down on you.', custom: 'points:15, meteors:on, gravity:low' },
  { name: 'White dwarf', about: 'Tiny paddles, with three boosts in store.', custom: 'size:60, boosts:3' },
  { name: 'Red giant', about: 'Huge paddles, for a ball fast enough to need them.', custom: 'points:9, ball:165, size:160' },
  { name: 'Three bodies', about: 'Dark stars, low gravity and wild spin all pull at the ball.', custom: 'spin:wild, stars:twin, gravity:low' },
  { name: 'Deep space', about: 'No walls, and no light but the ball.', custom: 'light:ball, walls:off' },
  { name: 'Asteroid belt', about: 'Small balls rain in, and a shield stops one ball per point.', custom: 'points:15, meteors:on, shields:on' },
  { name: 'Escape velocity', about: 'The ball arcs, until it flies too fast to fall.', custom: 'rally:fast, gravity:low' },
  { name: 'Big bang', about: 'Anything can happen: another anomaly for every point.', custom: 'chaos:on' },
  { name: 'Rogue planet', about: 'The centre line won’t stay put, and the ball won’t slow down.', custom: 'rally:fast, net:drifts' },
  { name: 'Gas giant', about: 'Slow clouds, a storm, and a pull that tires you twice as fast.', custom: 'points:9, stamina:half, zones:slow, twister:on' },
  { name: 'Light speed', about: 'The fastest ball there is, and paddles to match.', custom: 'ball:200, paddle:200' },
  { name: 'Dark matter', about: 'Something in the dark slows the ball down.', custom: 'light:ball, zones:slow' },
  { name: 'Free fall', about: 'No floor. What drops out at the bottom comes in at the top.', tall: 'No walls. What falls out on the right comes in on the left.', custom: 'walls:off, gravity:low' },
  { name: 'Solar storm', about: 'Meteors, a whirl and wild spin, all at once.', custom: 'points:15, spin:wild, meteors:on, twister:on' },
]

export const WEEK = 7 * 86_400_000
/** A week begins on Sunday at 0:00 UTC. This is the first one after 1970 began. */
const FIRST = 3 * 86_400_000
/** When the week began that this moment is in, for everybody at once. */
export const weekAt = (time: number) => FIRST + Math.floor((time - FIRST) / WEEK) * WEEK
/** How many past weeks can still be played. */
export const PAST = 13
/** For how many weeks a challenge doesn’t come back. */
const REST = 12

/** Any challenge that isn’t there in the weeks around, if possible without an anomaly of the week before or after. `weeks`: those that are known. */
export function draw(began: number, weeks: Week[], random = Math.random): Rule {
  const within = (most: number) => weeks.filter((week) => Math.abs(week.began - began) <= most * WEEK)
  const near = within(REST)
  const next = within(1).flatMap((week) => partsOf(week).anomalies)
  const rested = CHALLENGES.filter(({ name, custom }) => !near.some((week) => week.name === name || week.custom === custom))
  const apart = rested.filter((rule) => !partsOf(rule).anomalies.some((anomaly) => next.includes(anomaly)))
  const from = [apart, rested, CHALLENGES].find((some) => some.length)!
  return from[Math.floor(random() * from.length)]
}
/** The weeks among this one and the past ones that are missing in `weeks`, the oldest first, with a challenge for each. */
export function missing(now: number, weeks: Week[], random = Math.random) {
  const found: Week[] = []
  for (let began = now - PAST * WEEK; began <= now; began += WEEK) {
    if (!weeks.some((week) => week.began === began)) found.push({ began, ...draw(began, [...weeks, ...found], random) })
  }
  return found
}
/** A week as this version of the game can play it: without what is gone since, which can leave the standard game. */
export const playable = <W extends Rule>(week: W): W => ({ ...week, custom: madeOf(week.custom) })

/** The anomalies in some rules, and everything else that they change, for people to read. */
export function partsOf({ custom }: Rule) {
  const parts = custom.split(', ')
  const anomalies: Anomaly[] = Object.values(ANOMALIES).filter((anomaly) => parts.includes(anomaly.custom))
  const also = parts.filter((part) => !anomalies.some((anomaly) => anomaly.custom === part)).flatMap((part) => describe(part))
  return { anomalies, also }
}

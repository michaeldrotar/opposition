export interface Rule {
  name: string
  about: string
  /** The same on an upright screen, where the top is on the left. */
  tall?: string
  /** What it changes about the standard game. */
  custom: string
}
/** The daily rules, in the order in which they take turns. The game server reads them too, and it can't load `now.ts`. */
export const DAILY: Rule[] = [
  { name: 'Twin wells', about: 'Two dark stars bend every shot.', custom: 'stars:twin' },
  { name: 'Long night', about: 'Only the ball gives light.', custom: 'light:ball' },
  { name: 'Open sky', about: 'No walls. Out the top, in at the bottom.', tall: 'No walls. Out on the left, in on the right.', custom: 'walls:off' },
  { name: 'Meteor shower', about: 'Small balls rain in. Return what you can.', custom: 'points:11, meteors:on' },
  { name: 'Low gravity', about: 'Everything arcs.', custom: 'gravity:low' },
  { name: 'Heavy legs', about: 'Half the stamina, twice the bursts.', custom: 'stamina:half, burst:double' },
  { name: 'Snowball', about: 'The ball grows with every hit.', custom: 'growth:grows' },
  { name: 'Moving net', about: 'The centre line drifts, and power-ups go with it.', custom: 'net:drifts' },
]
/** The rule of a day since 1970, from midnight to midnight UTC. */
export const ruleOf = (day: number) => DAILY[((day % DAILY.length) + DAILY.length) % DAILY.length]

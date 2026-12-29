/** Ratings. A win and a defeat against the same player cancel out, so trading wins gets nobody anywhere. */
export const START = 1000
/** Matches before a player gets a league and a place on the leaderboard. */
export const PLACEMENT = 5
/** How often a day two players can meet and have it count. */
export const MEETINGS = 3

/** Players this close in rating are at the same level. */
export const NEAR = 150

/** The most one match can move a rating. The less is known about a player this season, the further it goes. */
const step = (played: number) => Math.max(24, 64 - 4 * played)
/** What a match does to one player's rating: more for a surprise, and never nothing. The other player's change is their own. */
export function change(me: { rating: number; played: number }, foe: number, won: boolean) {
  const expected = 1 / (1 + 10 ** ((foe - me.rating) / 400))
  return won ? Math.max(1, Math.round(step(me.played) * (1 - expected))) : Math.min(-1, -Math.round(step(me.played) * expected))
}

/** January to March 2027. It began a few days early, when ranked matches did. */
const FIRST = 2027 * 4
/** A season is three months, counted from the year 0. */
export const seasonOf = (time: number) => Math.max(FIRST, new Date(time).getUTCFullYear() * 4 + Math.floor(new Date(time).getUTCMonth() / 3))
export const seasonName = (season: number) => season === FIRST ? 'First season, until the end of March 2027' : `${['January to March', 'April to June', 'July to September', 'October to December'][season % 4]} ${Math.floor(season / 4)}`
/** What a player starts a new season with: halfway back to where everybody begins. */
export const carry = (rating: number) => Math.round((rating + START) / 2)

/** What the address of a season's leaderboard says, such as 2027-1. */
export const seasonKey = (season: number) => `${Math.floor(season / 4)}-${(season % 4) + 1}`
/** Every season so far, the latest first. */
export const seasonsUntil = (now: number) => Array.from({ length: seasonOf(now) - FIRST + 1 }, (_, i) => seasonOf(now) - i)

/** Real stars, from the hottest to the coolest. The bots have the same names, so always say that this is a rank. */
export const LEAGUES: { name: string; kind: string; color: string; from: number }[] = [
  { name: 'Alnitak', kind: 'Blue giant', color: '#6f9bff', from: 1400 },
  { name: 'Rigel', kind: 'Blue-white', color: '#a6c4ff', from: 1250 },
  { name: 'Vega', kind: 'White', color: '#dfe8ff', from: 1150 },
  { name: 'Procyon', kind: 'Pale yellow', color: '#fff3d0', from: 1050 },
  { name: 'Sol', kind: 'Yellow', color: '#ffd766', from: 950 },
  { name: 'Arcturus', kind: 'Orange', color: '#ff9a4d', from: 850 },
  { name: 'Proxima', kind: 'Red dwarf', color: '#ff5a3c', from: -Infinity },
]
export const leagueOf = (rating: number) => LEAGUES.find((l) => rating >= l.from)!.name
export const starColor = (league?: string) => LEAGUES.find((l) => l.name === league)?.color

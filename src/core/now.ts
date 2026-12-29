/** While working on the game, `?now=2027-01-03T23:59:50Z` starts the clock at another time. Builds leave this out. */
const asked = import.meta.env?.DEV && typeof location !== 'undefined' ? Date.parse(new URLSearchParams(location.search).get('now') ?? '') : NaN
const ahead = asked ? asked - Date.now() : 0

/** The time that decides which day it is, for the daily challenge and the events. */
export const now = () => Date.now() + ahead

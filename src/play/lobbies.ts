import { ruleBy } from '../core/weekly'
import type { GameMode, Way } from '../net/room'

/** What a lobby is for: how to meet somebody, what a custom game changes and whether that is the weekly challenge. */
export interface Lobby { way: Way; rules: string; mode?: GameMode }

const isCustom = ({ rules, mode }: Lobby) => !!rules && !mode
/** The kind of game. */
export const named = (lobby: Lobby) => (lobby.mode ? ruleBy(lobby.rules)!.name : lobby.rules ? 'Custom game' : lobby.way === 'rank' ? 'Ranked' : 'Unranked')
const some = (lobby: Lobby) => {
  const what = lobby.mode ? named(lobby) : named(lobby).toLowerCase()
  return `${/^[aeiou]/i.test(what) ? 'an' : 'a'} ${what} match`
}
/** What its player waits for. */
export const waits = (lobby: Lobby) => (lobby.way === 'private' ? 'Waiting for your friend' : isCustom(lobby) ? 'Custom game open' : `Looking for ${some(lobby)}`)

/** Both are the same lobby. Whether anybody can join can change without another one. */
export const alike = (a: Lobby, b: Lobby) => a.rules === b.rules && a.mode === b.mode && (a.way === 'rank') === (b.way === 'rank')
/** Before it is left. */
export const leaves = (lobby: Lobby) => `Leave your ${isCustom(lobby) ? 'custom' : lobby.mode ? named(lobby) : named(lobby).toLowerCase()} lobby?`
/** What somebody who opens it does next, after “Leave and”. */
export const opens = (lobby: Lobby) => (isCustom(lobby) ? 'open a new custom lobby' : lobby.way === 'private' ? `invite a friend to ${some(lobby)}` : `look for ${some(lobby)}`)

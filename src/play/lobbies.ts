import type { Kind, Way } from '../net/room'

/** What a lobby is for: how to meet somebody, what it changes about the rules and whether that is a holiday’s match or a weekly challenge, of which `week`. Its `name` may be known. */
export interface Lobby extends Kind { way: Way; name?: string }

const isCustom = ({ custom, mode }: Lobby) => !!custom && !mode
/** The kind of game. */
export const named = (lobby: Lobby) => (lobby.mode ? lobby.name ?? 'Weekly' : lobby.custom ? 'Custom game' : lobby.way === 'rank' ? 'Ranked' : 'Unranked')
const some = (lobby: Lobby) => {
  const what = lobby.mode ? named(lobby) : named(lobby).toLowerCase()
  return `${/^[aeiou]/i.test(what) ? 'an' : 'a'} ${what} match`
}
/** What its player waits for. */
export const waits = (lobby: Lobby) => (lobby.way === 'private' ? 'Waiting for your friend' : isCustom(lobby) ? 'Custom game open' : `Looking for ${some(lobby)}`)

/** How it goes with a lobby: nobody is there, there is no connection, somebody has just come, the browsers look for each other, the match is about to begin, or it came to nothing. */
export type Stage = 'waiting' | 'offline' | 'here' | 'connecting' | 'starting' | 'ended'
/** Two lines for the top of the screen: which lobby or who is there, and how it stands. A narrow screen shows what comes before the first plain space. */
export function stands(stage: Stage, lobby: Lobby, foe: string): [title: string, text: string] {
  const kind = `${solid(isCustom(lobby) ? 'Custom' : named(lobby))} lobby`
  if (stage === 'waiting') return [kind, `${lobby.way === 'private' ? 'Waiting' : 'Looking'} ${solid(lobby.way === 'private' ? 'for your friend' : 'for a player')}`]
  if (stage === 'offline') return [kind, solid('Not connected')]
  if (stage === 'ended') return [kind, solid('Search ended')]
  return [solid(foe), solid({ here: 'Is here', connecting: 'Connecting', starting: 'Match starting' }[stage])]
}
/** On one line. */
const solid = (text: string) => text.replaceAll(' ', '\u00a0')

/** Both are the same lobby. Whether anybody can join can change without another one. */
export const alike = (a: Lobby, b: Lobby) => a.custom === b.custom && a.mode === b.mode && a.week === b.week && (a.way === 'rank') === (b.way === 'rank')
/** Before it is left. */
export const leaves = (lobby: Lobby) => `Leave your ${isCustom(lobby) ? 'custom' : lobby.mode ? named(lobby) : named(lobby).toLowerCase()} lobby?`
/** What somebody who opens it does next, after “Leave and”. */
export const opens = (lobby: Lobby) => (isCustom(lobby) ? 'open a new custom lobby' : lobby.way === 'private' ? `invite a friend to ${some(lobby)}` : `look for ${some(lobby)}`)

/** What the game's database and the game say to each other to bring two players together. */
export type Signal = { sdp: string } | { relay: true }
/** `daily`: a game of the daily rule, which is what its `custom` says. `together`: one of Together, which has a `custom` of its own. `event`: one of an event, whose rules `custom` says. */
export type GameMode = 'daily' | 'together' | 'event'
/** `custom`: what a custom game changes about the rules. */
export interface OpenGame { id: string; name: string; custom?: string; mode?: GameMode }
export interface Room {
  id: string
  self: string
  hostId: string
  /** What the host can give to a friend. */
  code?: string
  custom?: string
  mode?: GameMode
  foe?: { id: string; name: string; signal?: Signal }
  /** Only somebody at the same level will do so far. */
  picky?: true
  /** The match counts for the leaderboard. It has an id once both players are connected. */
  ranked?: { foeKey: ArrayBuffer; match?: string }
}
/** A game that a code leads to. */
export interface Invitation extends OpenGame { open: boolean }
/** Without vowels, so that a code is never a word, and nothing that looks like something else. */
export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'
export const CODE_LENGTH = 5
/** The code in what somebody typed or pasted, which can be a whole link. */
export function toCode(text: string) {
  const code = (/[?&]join=([^&#\s]*)/.exec(text)?.[1] ?? text).toUpperCase().replace(/[\s-]/g, '')
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null
}
/** A player's place: a rating and a league, or how many matches are left until they get one. */
export interface Standing { name: string; won: number; lost: number; rating?: number; league?: string; placing?: number }
/** The leagues that both players of a ranked match had when it began, if they were placed. */
export interface Leagues { you?: string; foe?: string }
export interface Verdict { won: boolean; change: number; you?: Standing }
/** How to get into a game: join one, host one that is on the list or one that is not (`private`), or be brought together with somebody else for a ranked match. */
export type Way = { join: string } | 'host' | 'private' | 'rank'
/** `gone`: the game is over or its host has left. `full`: somebody else was first. `busy`: too many games. `account`: a ranked match takes one. */
export type RoomResponse = Room | { status: 'gone' | 'full' | 'busy' | 'account' }
/** How long to look for somebody at the same level before anybody will do. */
export const pickyMs = 30_000
export const signalLimit = 24_000
/** How often a player shows that they are still there, and how long they keep their place without. */
export const beatMs = 20_000
export const leaseMs = 50_000

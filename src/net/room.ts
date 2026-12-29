/** What the game's database and the game say to each other to bring two players together. */
export type Signal = { sdp: string } | { relay: true }
/** A game of a weekly challenge, this week’s or a past one, or of a holiday, whose rules its `custom` says. */
export type GameMode = 'weekly' | 'holiday'
/** `custom`: what it changes about the rules. `week`: when the week of a weekly challenge began, which decides about its rules. */
export interface Kind { custom?: string; mode?: GameMode; week?: number }
export interface OpenGame extends Kind { id: string; name: string }
export interface Room extends Kind {
  id: string
  self: string
  hostId: string
  /** What the host can give to a friend. */
  code?: string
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
/** `void`: the match never began for one of the two, and counts for neither. */
export interface Verdict { won: boolean; change: number; void?: true; you?: Standing }
/** How to get into a game: join one, open a lobby for anybody who wants the same kind (`host`) or only for a friend (`private`), or be brought together with somebody else for a ranked match. These are counted, so keep them the same. */
export type Way = { join: string } | 'host' | 'private' | 'rank'
/** `gone`: the game is over or its host has left. `full`: somebody else was first. `busy`: too many games. `account`: a ranked match takes one. `past`: that weekly challenge is from too long ago, or this game no longer has that holiday. */
export type RoomResponse = Room | { status: 'gone' | 'full' | 'busy' | 'account' | 'past' }
/** How long to look for somebody at the same level before anybody will do. */
export const pickyMs = 30_000
export const signalLimit = 24_000
/** How often a player shows that they are still there, and how long they keep their place without. */
export const beatMs = 20_000
export const leaseMs = 50_000

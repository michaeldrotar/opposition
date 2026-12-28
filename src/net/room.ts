/** What the game's database and the game say to each other to bring two players together. */
export type Signal = { sdp: string } | { relay: true }
export interface OpenGame { id: string; name: string }
export interface Room {
  id: string
  self: string
  hostId: string
  /** What the host can give to a friend. */
  code?: string
  foe?: { id: string; name: string; signal?: Signal }
}
/** A game that a code leads to. */
export interface Invitation { id: string; name: string; open: boolean }
/** Without vowels, so that a code is never a word, and nothing that looks like something else. */
export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'
export const CODE_LENGTH = 5
/** The code in what somebody typed or pasted, which can be a whole link. */
export function toCode(text: string) {
  const code = (/[?&]join=([^&#\s]*)/.exec(text)?.[1] ?? text).toUpperCase().replace(/[\s-]/g, '')
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null
}
/** How to get into a game: join one, host one that is on the list, or host one that is not. */
export type Way = { join: string } | 'host' | 'private'
/** `gone`: the game is over or its host has left. `full`: somebody else was first. `busy`: too many games. */
export type RoomResponse = Room | { status: 'gone' | 'full' | 'busy' }
export const signalLimit = 24_000
/** How often a player shows that they are still there, and how long they keep their place without. */
export const beatMs = 20_000
export const leaseMs = 50_000

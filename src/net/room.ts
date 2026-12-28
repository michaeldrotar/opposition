/** What the game's database and the game say to each other to bring two players together. */
export type Signal = { sdp: string } | { relay: true }
export interface OpenGame { id: string; name: string }
export interface Room {
  id: string
  self: string
  hostId: string
  foe?: { id: string; name: string; signal?: Signal }
}
/** How to get into a game: join one from the list, host one there, or play whoever is looking for a match. */
export type Way = { join: string } | 'host' | 'seek'
/** `gone`: the game is over or its host has left. `full`: somebody else was first. `busy`: too many games. */
export type RoomResponse = Room | { status: 'gone' | 'full' | 'busy' }
export const signalLimit = 24_000
/** How often a player shows that they are still there, and how long they keep their place without. */
export const beatMs = 20_000
export const leaseMs = 50_000

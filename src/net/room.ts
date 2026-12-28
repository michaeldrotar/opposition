/** What the website and the game say to each other to bring two players together. */
export type Signal = { sdp: string } | { relay: true }
export interface OpenGame { id: string; name: string }
export interface Room {
  id: string
  self: string
  hostId: string
  foe?: { id: string; name: string; signal?: Signal }
}
/** `gone`: the game is over or its host has left. `full`: somebody else was first. `busy`: too many games. */
export type RoomResponse = Room | { status: 'gone' | 'full' | 'busy' | 'left' }
export const signalLimit = 24_000

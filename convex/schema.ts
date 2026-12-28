import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

/** The browser alone knows its `token`. The other player only ever sees `id`. */
export const member = v.object({
  id: v.string(),
  token: v.string(),
  name: v.string(),
  signal: v.optional(v.union(v.object({ sdp: v.string() }), v.object({ relay: v.literal(true) }))),
})

export default defineSchema({
  /** A game is `open` until somebody joins, and again if they leave. One with `anyone` is not on the list: its host plays whoever looks for a match next. */
  games: defineTable({ host: member, guest: v.optional(member), open: v.boolean(), anyone: v.optional(v.literal(true)) }).index('by_open', ['open', 'anyone']),
  /** When each player was last heard. Kept apart from the game, so that a sign of life does not send the game to everybody watching it. */
  seats: defineTable({ game: v.id('games'), token: v.string(), seen: v.number() }).index('by_token', ['token']).index('by_game', ['game']),
})

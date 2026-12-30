import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

/** The browser alone knows its `token`. The other player only ever sees `id`. */
export const member = v.object({
  id: v.string(),
  token: v.string(),
  name: v.string(),
  signal: v.optional(v.union(v.object({ sdp: v.string() }), v.object({ relay: v.literal(true) }))),
  /** What the browser signs its matches with. */
  key: v.optional(v.bytes()),
  /** Their account, if they are signed in. */
  user: v.optional(v.string()),
  /** Connected to the other player, and ready for a ranked match. */
  ready: v.optional(v.literal(true)),
})

/** What a game is, if it is neither standard nor simply custom. */
export const gameMode = v.union(v.literal('weekly'), v.literal('holiday'))
export const side = v.union(v.literal('host'), v.literal('guest'))
export const saved = v.object({
  name: v.string(),
  level: v.number(),
  sound: v.boolean(),
  stopOnLift: v.boolean(),
  burstLeft: v.boolean(),
  rumble: v.boolean(),
  taught: v.array(v.string()),
  favorites: v.array(v.string()),
  recent: v.array(v.string()),
  won: v.array(v.number()),
  lost: v.array(v.number()),
  cosmetics: v.record(v.string(), v.boolean()),
})
/** Whether a holiday comes at all, and how many days before and after its day it is on. */
export const holiday = v.object({ on: v.optional(v.boolean()), before: v.optional(v.number()), after: v.optional(v.number()) })
const contender = v.object({
  token: v.string(),
  name: v.string(),
  key: v.bytes(),
  user: v.string(),
  /** What they had when the match began, if they were placed. */
  league: v.optional(v.string()),
})

export default defineSchema({
  /** The weekly challenges, each as it was when it was picked or last edited. Later changes to the game leave them alone. */
  weeks: defineTable({
    began: v.number(),
    name: v.string(),
    about: v.string(),
    tall: v.optional(v.string()),
    custom: v.string(),
  }).index('by_began', ['began']),
  /** A game is `open` until somebody joins, and again if they leave. */
  games: defineTable({
    host: member,
    guest: v.optional(member),
    open: v.boolean(),
    /** What a friend can join with, by typing it or in a link. */
    code: v.optional(v.string()),
    /** Not everybody can join: it is not on the list, and takes the code. Its host can change that at any time. */
    unlisted: v.optional(v.literal(true)),
    /** What a custom game changes about the rules. */
    custom: v.optional(v.string()),
    /** Those rules are the ones of a holiday, or of a weekly challenge, whose week began then. */
    mode: v.optional(gameMode),
    week: v.optional(v.number()),
    /** It is not on the list either: its host is looking for a ranked match. */
    ranked: v.optional(v.literal(true)),
    /** The version of the rules that its host plays by. */
    rules: v.optional(v.number()),
    /** The host's. While `picky`, they only play somebody close to it. */
    rating: v.optional(v.number()),
    picky: v.optional(v.literal(true)),
    match: v.optional(v.id('matches')),
  }).index('by_open', ['open', 'ranked']).index('by_code', ['code'])
    .index('by_host', ['host.user']).index('by_guest', ['guest.user']),
  /** When each player was last heard. Kept apart from the game, so that a sign of life does not send the game to everybody watching it. */
  seats: defineTable({ game: v.id('games'), token: v.string(), seen: v.number() }).index('by_token', ['token']).index('by_game', ['game']),
  /** Ranked matches, from the moment both players are connected. */
  matches: defineTable({
    host: contender,
    guest: contender,
    /** Both accounts, in alphabetical order. */
    pair: v.string(),
    seed: v.number(),
    rules: v.number(),
    /** These two have not met too often today. */
    counts: v.boolean(),
    /** Who broke it off, in the order in which it was heard. `begun`: whether they could show that the match had begun for the other too. Older pages don't say. */
    broken: v.array(v.object({ side, how: v.union(v.literal('quit'), v.literal('lost'), v.literal('silent')), begun: v.optional(v.boolean()) })),
    result: v.optional(v.object({ winner: v.union(side, v.literal('nobody'), v.literal('void')), host: v.number(), guest: v.number() })),
    /** Both players' inputs, to look into a match that seems wrong. */
    film: v.optional(v.bytes()),
  }).index('by_pair', ['pair']).index('by_host', ['host.user']).index('by_guest', ['guest.user']),
  /** Everybody with an account who has played a ranked match, once for each season. `placed` puts them on the leaderboard. */
  players: defineTable({ user: v.string(), season: v.number(), name: v.string(), rating: v.number(), won: v.number(), lost: v.number(), placed: v.boolean() })
    .index('by_user', ['user', 'season']).index('by_rating', ['season', 'placed', 'rating']),
  /** What the game keeps for everybody with an account. */
  saves: defineTable({
    user: v.string(),
    /** The results and the rewards in it have all been checked. */
    saved,
    /** Results from before they signed in, which nobody could check, and the browsers that they came from. */
    before: v.object({ won: v.array(v.number()), lost: v.array(v.number()) }),
    guests: v.array(v.string()),
    /** When the latest matches began that count. None that began by `since` can count any more. */
    counted: v.array(v.number()),
    since: v.number(),
  }).index('by_user', ['user']),
  /** Rewards that somebody without an account has earned. The browser alone knows the `code`, and hands it in once its player signs in. */
  vouchers: defineTable({ code: v.string(), cosmetic: v.string() }).index('by_code', ['code']),
  /** What an admin has changed about the holidays that all Stay Put Games share, as last heard from there, and when that was asked for and answered. */
  holidays: defineTable({ changed: v.record(v.string(), holiday), asked: v.number(), heard: v.number() }),
})

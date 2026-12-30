/** The weekly challenges: picks one for every week, keeps it, and lets an admin change it. */
import { v } from 'convex/values'
import { madeOf } from '../src/core/custom'
import { missing, PAST, playable, WEEK, weekAt, type Week } from '../src/core/weekly'
import type { Doc } from './_generated/dataModel'
import { mutation, query, type QueryCtx } from './_generated/server'
declare const process: { env: Record<string, string | undefined> }

/** This database is on this computer. Convex itself says where it is, and nobody can set that, so this is never true of one on the internet. */
export const isLocal = () => /^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.CONVEX_CLOUD_URL ?? '')

/** This week and those before it that can still be played, the newest first. */
const recorded = (ctx: QueryCtx) =>
  ctx.db.query('weeks').withIndex('by_began', (q) => q.gte('began', weekAt(Date.now()) - PAST * WEEK)).order('desc').collect()
/** The rules of the week that began then, if it can still be played. */
export const rulesOf = async (ctx: QueryCtx, began?: number) => {
  const week = (await recorded(ctx)).find((week) => week.began === began)
  return week && playable(week).custom
}

const plain = ({ _id, _creationTime, ...week }: Doc<'weeks'>): Week => week
/** This doesn’t ask for the time, because the answer only changes when a week does. */
export const list = query({
  args: {},
  handler: async (ctx): Promise<Week[]> =>
    (await ctx.db.query('weeks').withIndex('by_began').order('desc').take(PAST + 1)).map(plain),
})

/** Pick a challenge for this week and for every past one that has none, and say when this week began. It runs on time by itself, and whenever somebody finds that one is missing. */
export const begin = mutation({
  args: {},
  handler: async (ctx) => {
    const now = weekAt(Date.now())
    for (const week of missing(now, await recorded(ctx))) await ctx.db.insert('weeks', week)
    return now
  },
})

/**
 * Admins have `admin` among the roles that Clerk keeps for their account and signs into their
 * pass. A database on this computer takes everybody for one.
 */
async function isAdmin(ctx: QueryCtx) {
  if (isLocal()) return true
  const roles = (await ctx.auth.getUserIdentity())?.roles
  return Array.isArray(roles) && roles.includes('admin')
}
/** How many weeks an admin gets at once. */
const PORTION = 26
/** The weeks that began before this one, the newest first, and whether there are even older ones. No week is ever deleted. */
export const earlier = query({
  args: { before: v.number() },
  handler: async (ctx, { before }): Promise<{ weeks: Week[]; more: boolean }> => {
    if (!(await isAdmin(ctx))) throw new Error('Only an admin can see earlier weeks')
    const found = await ctx.db.query('weeks').withIndex('by_began', (q) => q.lt('began', before)).order('desc').take(PORTION + 1)
    return { weeks: found.slice(0, PORTION).map(plain), more: found.length > PORTION }
  },
})
/** The pages show these as they are. */
const isText = (text: string, most: number) => !!text && text.length <= most && !text.includes('<')
/** Change what a week is. Matches that have begun go on by the old rules, and whoever still waits for a player gets the new ones. */
export const edit = mutation({
  args: { began: v.number(), name: v.string(), about: v.string(), tall: v.optional(v.string()), custom: v.string() },
  handler: async (ctx, { began, name, about, tall, custom }) => {
    if (!(await isAdmin(ctx))) throw new Error('Only an admin can change a week')
    const week = (await recorded(ctx)).find((week) => week.began === began)
    if (!week) throw new Error('There is no such week')
    if (!isText(name, 30) || !isText(about, 120) || (tall !== undefined && !isText(tall, 120))) throw new Error('Not a text for a week')
    const rules = madeOf(custom)
    await ctx.db.replace(week._id, { began, name, about, ...(tall && { tall }), custom: rules })
    for await (const game of ctx.db.query('games').withIndex('by_open', (q) => q.eq('open', true))) {
      if (game.week === began) await ctx.db.patch(game._id, { custom: rules || undefined })
    }
  },
})

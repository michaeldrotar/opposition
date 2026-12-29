/** The weekly challenges: picks one when a week begins, and keeps it. */
import { v } from 'convex/values'
import { CHALLENGES, draw, HOLIDAYS, holidayIn, PAST, playable, record, WEEK, weekAt, type Week } from '../src/core/weekly'
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server'

/** This week and those before it that can still be played, the newest first. */
const recorded = (ctx: QueryCtx) =>
  ctx.db.query('weeks').withIndex('by_began', (q) => q.gte('began', weekAt(Date.now()) - PAST * WEEK)).order('desc').collect()

/** Whether these are the rules of a week that can be played now. */
export const isOpen = async (ctx: QueryCtx, custom: string) => (await recorded(ctx)).some((week) => week.custom === custom && playable(week))

/** This doesn’t ask for the time, because the answer only changes when a week is recorded. */
export const list = query({
  args: {},
  handler: async (ctx): Promise<Week[]> =>
    (await ctx.db.query('weeks').withIndex('by_began').order('desc').take(PAST + 1)).map(({ _id, _creationTime, ...week }) => week),
})

/** Record this week’s challenge, unless that has been done, and say when the week began. It runs on time by itself, and whenever somebody asks and finds none. */
export const begin = mutation({
  args: {},
  handler: async (ctx) => {
    const began = weekAt(Date.now())
    const last = await recorded(ctx)
    if (last[0]?.began !== began) await ctx.db.insert('weeks', record(began, holidayIn(began) ?? draw(began, last)))
    return began
  },
})

/** For an emergency, by hand: give this week another challenge, the one with that `name` or any. */
export const replace = internalMutation({
  args: { name: v.optional(v.string()) },
  handler: async (ctx, { name }) => {
    const began = weekAt(Date.now())
    const last = await recorded(ctx)
    const rule = name === undefined ? draw(began, last) : [...CHALLENGES, ...HOLIDAYS].find((one) => one.name === name)
    if (!rule) throw new Error(`There is no challenge called ${name}`)
    if (last[0]?.began === began) await ctx.db.delete(last[0]._id)
    await ctx.db.insert('weeks', record(began, rule))
    return rule.name
  },
})

/** What happens here when somebody deletes their account. */
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalMutation } from './_generated/server'
import { close } from './games'

/** How many matches to delete at once. They hold every move, so all of them could be too much. */
const batch = 20
/** A pass that was given out before still works for a minute. */
const passMs = 120_000

/** Delete everything that is kept with an account, and again once nobody can sign in with it any more. */
export const erase = internalMutation({
  args: { user: v.string(), again: v.optional(v.boolean()) },
  handler: async (ctx, { user, again }) => {
    for (const p of await ctx.db.query('players').withIndex('by_user', (q) => q.eq('user', user)).collect()) await ctx.db.delete(p._id)
    for (const s of await ctx.db.query('saves').withIndex('by_user', (q) => q.eq('user', user)).collect()) await ctx.db.delete(s._id)
    for (const c of await ctx.db.query('copies').withIndex('by_user', (q) => q.eq('user', user)).collect()) await ctx.db.delete(c._id)
    const games = [
      ...(await ctx.db.query('games').withIndex('by_host', (q) => q.eq('host.user', user)).collect()),
      ...(await ctx.db.query('games').withIndex('by_guest', (q) => q.eq('guest.user', user)).collect()),
    ]
    for (const g of games) await close(ctx, g._id)
    const matches = [
      ...(await ctx.db.query('matches').withIndex('by_host', (q) => q.eq('host.user', user)).take(batch)),
      ...(await ctx.db.query('matches').withIndex('by_guest', (q) => q.eq('guest.user', user)).take(batch)),
    ]
    for (const m of matches) await ctx.db.delete(m._id)
    if (matches.length >= batch) await ctx.scheduler.runAfter(0, internal.accounts.erase, { user, again })
    else if (!again) await ctx.scheduler.runAfter(passMs, internal.accounts.erase, { user, again: true })
  },
})

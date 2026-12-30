/** What the game keeps for players with an account. It takes their word for all of it, as long as it makes sense. */
import { v } from 'convex/values'
import { blank, change, join, type Saved } from '../src/core/saved'
import { mutation } from './_generated/server'
import { saved as savedFields } from './schema'

const { favorites, ...fields } = savedFields.fields
const batch = v.object({
  id: v.string(),
  changes: v.object({ ...v.object(fields).partial().fields, star: v.optional(favorites), unstar: v.optional(favorites) }),
  guest: v.optional(v.literal(true)),
})
/** How many of the last batches to remember, so that none counts twice. */
const SEEN = 50

/** Take in what is new on one device, and say how everything stands. `user`: who the page thinks it is. If somebody else has signed in since, nothing happens. */
export const sync = mutation({
  args: { user: v.string(), batch: v.optional(batch) },
  handler: async (ctx, { user, batch }): Promise<Saved | null> => {
    if ((await ctx.auth.getUserIdentity())?.subject !== user) return null
    const known = await ctx.db.query('saves').withIndex('by_user', (q) => q.eq('user', user)).unique()
    let { saved, seen }: { saved: Saved; seen: string[] } = known ?? { saved: blank(), seen: [] }
    const id = batch?.id.slice(0, 36)
    if (batch && id && !seen.includes(id)) {
      saved = (known && batch.guest ? join : change)(saved, batch.changes)
      seen = [id, ...seen].slice(0, SEEN)
      if (known) await ctx.db.patch(known._id, { saved, seen })
    }
    if (!known) await ctx.db.insert('saves', { user, saved, seen })
    return saved
  },
})

/** What the game keeps for players with an account. It takes their word for all of it, as long as it makes sense. */
import { v } from 'convex/values'
import { blank, change, join, sane, SETTINGS, settingsOf, whole, type Saved, type Settings } from '../src/core/saved'
import type { Doc } from './_generated/dataModel'
import { internalMutation, internalQuery, mutation, type MutationCtx } from './_generated/server'

const batch = v.object({
  id: v.string(),
  /** Of any kind, because a batch that is refused would hold up everything behind it. */
  changes: v.any(),
  guest: v.optional(v.literal(true)),
})
/** How many of the last batches to remember, so that none counts twice. */
const SEEN = 50
const DAY = 24 * 60 * 60_000
/** How many earlier versions to keep of each kind. */
const KEEP = { last: 10, daily: 3 }

/** What was kept, as `whole` has it, with the settings for versions of the game from before each device kept its own. */
const full = (kept: unknown): Saved & Settings => ({ ...SETTINGS, ...whole(kept), ...settingsOf(kept) })

/** Put something else in place of what is kept, which stays as an earlier version. */
async function replace(ctx: MutationCtx, { _id, user, saved: old }: Doc<'saves'>, saved: Saved & Settings, seen: string[]) {
  const until = Date.now()
  if (JSON.stringify(full(old)) !== JSON.stringify(saved)) for (const kind of ['last', 'daily'] as const) {
    const kept = await ctx.db.query('copies').withIndex('by_user', (q) => q.eq('user', user).eq('kind', kind)).order('desc').collect()
    if (kind === 'daily' && kept.length && until - kept[0].until < DAY) continue
    for (const copy of kept.slice(KEEP[kind] - 1)) await ctx.db.delete(copy._id)
    await ctx.db.insert('copies', { user, kind, until, saved: old })
  }
  await ctx.db.patch(_id, { saved, seen })
}

/** Take in what is new on one device, and say how everything stands. `user`: who the page thinks it is. If somebody else has signed in since, nothing happens. */
export const sync = mutation({
  args: { user: v.string(), batch: v.optional(batch) },
  handler: async (ctx, { user, batch }): Promise<Saved | null> => {
    if ((await ctx.auth.getUserIdentity())?.subject !== user) return null
    const known = await ctx.db.query('saves').withIndex('by_user', (q) => q.eq('user', user)).unique()
    let saved = full(known?.saved ?? blank())
    let seen = known?.seen ?? []
    const id = batch?.id.slice(0, 36)
    if (batch && id && !seen.includes(id)) {
      const added = known && batch.guest
      saved = full({ ...(added ? join : change)(saved, sane(batch.changes)), ...settingsOf(saved), ...(!added && settingsOf(batch.changes)) })
      seen = [id, ...seen].slice(0, SEEN)
      if (known) await replace(ctx, known, saved, seen)
    }
    if (!known) await ctx.db.insert('saves', { user, saved, seen })
    return saved
  },
})

/** The earlier versions of what somebody has, the latest first. Only for whoever runs the database. */
export const earlier = internalQuery({
  args: { user: v.string() },
  handler: async (ctx, { user }) => (await ctx.db.query('copies').withIndex('by_user', (q) => q.eq('user', user)).collect())
    .sort((a, b) => b.until - a.until)
    .map(({ _id, kind, until, saved }) => ({ copy: _id, kind, until: new Date(until).toISOString(), saved })),
})
/** Go back to one of them. What it replaces is kept in turn. Pages that are open show it once they next ask, and add what they haven’t sent so far. */
export const restore = internalMutation({
  args: { copy: v.id('copies') },
  handler: async (ctx, { copy }) => {
    const { user, saved } = (await ctx.db.get(copy)) ?? {}
    const known = user && (await ctx.db.query('saves').withIndex('by_user', (q) => q.eq('user', user)).unique())
    if (!saved || !known) throw new Error('There is no such version')
    await replace(ctx, known, full(saved), known.seen)
  },
})

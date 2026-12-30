/** What the game keeps for players. Their own choices are kept as they come. Results against AIs and rewards only count once the match has been played again here. */
import { v, type Infer } from 'convex/values'
import { COSMETICS, holidayOf, type Cosmetic } from '../src/core/holidays'
import { LEVELS } from '../src/core/bots'
import { judge } from '../src/core/referee'
import { blank, change, type Saved } from '../src/core/saved'
import type { Doc } from './_generated/dataModel'
import { mutation, type MutationCtx } from './_generated/server'
import { isOn } from './holidays'
import { saved as savedFields } from './schema'

const { name, level, sound, stopOnLift, burstLeft, rumble, taught, recent, cosmetics } = savedFields.fields
const changes = v.object({
  ...v.object({ name, level, sound, stopOnLift, burstLeft, rumble, taught, recent, cosmetics }).partial().fields,
  star: v.optional(v.array(v.string())),
  unstar: v.optional(v.array(v.string())),
})
const played = v.union(
  v.object({ version: v.string(), custom: v.string(), level: v.number(), began: v.number(), moves: v.string() }),
  v.object({ version: v.string(), custom: v.string(), seed: v.number(), moves: v.string(), theirs: v.string() }),
)
/** What somebody had before they signed in on a browser. `codes` are for the rewards among it. */
const guest = v.object({ id: v.string(), changes, won: v.array(v.number()), lost: v.array(v.number()), codes: v.array(v.string()) })

const DAY = 86_400_000
/** How many matches to remember, and for how long, so that none counts twice. */
const REMEMBER = { matches: 100, days: 30 }
/** How many results somebody can bring along for each AI. */
const MOST = 10_000

/** The reward that a finished match of a holiday earns. `null` for none. */
async function rewardOf(ctx: MutationCtx, match: Infer<typeof played>): Promise<Cosmetic | null | 'later'> {
  const holiday = holidayOf(match.custom)
  if (!holiday) return null
  const on = await isOn(ctx, holiday.id)
  return on === 'later' ? on : on && judge(match) !== null ? holiday.cosmetic : null
}

const add = (a: number[], b: number[]) => LEVELS.map((_, i) => (a[i] ?? 0) + (b[i] ?? 0))
const claimed = (results: number[]) => results.map((n) => Math.max(0, Math.min(MOST, Math.floor(n) || 0)))

/**
 * Take in what is new on one device, and say how everything stands. It is all right to send
 * the same twice. `user`: who the page thinks it is. If somebody else has signed in since,
 * nothing happens. `match`: one at a time, because each takes a while to check. `wears`: whether its reward is turned on.
 */
export const sync = mutation({
  args: { user: v.string(), changes: v.optional(changes), guest: v.optional(guest), match: v.optional(played), wears: v.optional(v.boolean()) },
  handler: async (ctx, { user, changes, guest, match, wears = true }): Promise<{ saved: Saved; now: number; match?: 'counted' | 'refused' | 'later' } | null> => {
    if ((await ctx.auth.getUserIdentity())?.subject !== user) return null
    const now = Date.now()
    const known = await ctx.db.query('saves').withIndex('by_user', (q) => q.eq('user', user)).unique()
    let { saved, before, guests, counted, since }: Omit<Doc<'saves'>, '_id' | '_creationTime' | 'user'> = known ?? { saved: blank(), before: { won: [], lost: [] }, guests: [], counted: [], since: 0 }
    const old = JSON.stringify([saved, before, guests, counted, since])
    if (guest) {
      // Whoever has an account already keeps its settings, and adds to its lists.
      const { taught, star, recent } = guest.changes
      saved = change(saved, known ? { taught, star, recent } : guest.changes)
      for (const code of guest.codes.slice(0, Object.keys(COSMETICS).length)) {
        const voucher = await ctx.db.query('vouchers').withIndex('by_code', (q) => q.eq('code', code)).unique()
        if (!voucher) continue
        await ctx.db.delete(voucher._id)
        saved = { ...saved, cosmetics: { [voucher.cosmetic]: guest.changes.cosmetics?.[voucher.cosmetic] ?? true, ...saved.cosmetics } }
      }
      if (!guests.includes(guest.id) && [...guest.won, ...guest.lost].some(Boolean)) {
        before = { won: add(before.won, claimed(guest.won)), lost: add(before.lost, claimed(guest.lost)) }
        guests = [...guests, guest.id].slice(-20)
      }
    }
    if (changes) saved = change(saved, changes)
    let verdict: 'counted' | 'refused' | 'later' | undefined
    if (match?.custom) {
      const reward = await rewardOf(ctx, match)
      verdict = reward === 'later' ? 'later' : reward ? 'counted' : 'refused'
      if (reward && reward !== 'later') saved = { ...saved, cosmetics: { [reward]: wears, ...saved.cosmetics } }
    } else if (match && 'level' in match && counted.includes(match.began)) verdict = 'counted'
    else if (match) {
      const won = 'level' in match && match.began > since && match.began < now + DAY ? judge(match) : null
      verdict = won === null ? 'refused' : 'counted'
      if (won !== null && 'level' in match) {
        const list = won ? 'won' : 'lost'
        saved = { ...saved, [list]: add(saved[list], LEVELS.map((_, i) => Number(i === match.level))) }
        const all = [...counted, match.began].sort((a, b) => b - a)
        counted = all.slice(0, REMEMBER.matches).filter((began) => began > now - REMEMBER.days * DAY)
        since = Math.max(since, ...all.slice(counted.length))
      }
    }
    const next = { user, saved, before, guests, counted, since }
    if (!known) await ctx.db.insert('saves', next)
    else if (JSON.stringify([saved, before, guests, counted, since]) !== old) await ctx.db.replace(known._id, next)
    return { saved: { ...saved, won: add(saved.won, before.won), lost: add(saved.lost, before.lost) }, now, ...(verdict && { match: verdict }) }
  },
})

/** Check a holiday’s match of somebody without an account, and give out a code for its reward. */
export const vouch = mutation({
  args: { match: played },
  handler: async (ctx, { match }): Promise<{ code: string } | 'refused' | 'later'> => {
    const cosmetic = await rewardOf(ctx, match)
    if (!cosmetic || cosmetic === 'later') return cosmetic ?? 'refused'
    const code = crypto.randomUUID()
    await ctx.db.insert('vouchers', { code, cosmetic })
    return { code }
  },
})

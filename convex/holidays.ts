/** Whether a holiday is on, for the rewards. The pages load the schedule that all Stay Put Games share: https://github.com/michaeldrotar/stay-put-games#holidays. The database knows its usual dates, and asks the studio's site what an admin has changed only when somebody finishes a match of a holiday that seems to be over. */
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalAction, internalMutation, type MutationCtx } from './_generated/server'
import { holiday } from './schema'
import { isLocal } from './weeks'

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Easter Sunday of the western churches, as a day in March: the 32nd is April 1. */
function easterSunday(year: number): number {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  return h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 22
}
const fourthThursday = (year: number) => 22 + ((11 - new Date(Date.UTC(year, 10, 1)).getUTCDay()) % 7)
/** Copied from the studio's schedule. The `day` of one that moves depends on the year. */
const USUAL: Record<string, { month: number; day: number | ((year: number) => number); before: number; after: number }> = {
  'new-year': { month: 1, day: 1, before: 2, after: 2 },
  valentines: { month: 2, day: 14, before: 2, after: 0 },
  'st-patricks': { month: 3, day: 17, before: 2, after: 0 },
  easter: { month: 3, day: easterSunday, before: 7, after: 1 },
  perseids: { month: 8, day: 12, before: 2, after: 2 },
  halloween: { month: 10, day: 31, before: 14, after: 1 },
  thanksgiving: { month: 11, day: fourthThursday, before: 3, after: 3 },
  christmas: { month: 12, day: 25, before: 24, after: 1 },
}
const CHANGED = 'https://www.stayputgames.com/api/holidays'
/** What an admin changes counts here after this time at the latest. */
const FRESH = 10 * 60_000
/** A match that couldn’t be sent at once still earns its reward for this long after the holiday. */
const LATE = 7 * DAY

/** The midnight in UTC that its day begins with. */
export function dayIn(year: number, id: string): number {
  const { month, day } = USUAL[id]
  return Date.UTC(year, month - 1, typeof day === 'number' ? day : day(year))
}
/** `later`: ask again in a minute, because the studio's site has just been asked. */
export async function isOn(ctx: MutationCtx, id: string): Promise<boolean | 'later'> {
  if (isLocal()) return true
  const now = Date.now()
  const known = await ctx.db.query('holidays').first()
  const { before, after, on = true } = { ...USUAL[id], ...known?.changed[id] }
  const year = new Date(now).getUTCFullYear()
  // From the first midnight anywhere, at UTC+14, to the last one, at UTC−12.
  if (on && [year - 1, year, year + 1].map((y) => dayIn(y, id)).some((at) => at - before * DAY - 14 * HOUR <= now && now < at + (after + 1) * DAY + 12 * HOUR + LATE)) return true
  if (known && now - known.heard < FRESH) return false
  if (!known) await ctx.db.insert('holidays', { changed: {}, asked: now, heard: 0 })
  else if (now - known.asked < 30_000) return 'later'
  else await ctx.db.patch(known._id, { asked: now })
  await ctx.scheduler.runAfter(0, internal.holidays.ask, {})
  return 'later'
}

export const ask = internalAction({
  args: {},
  handler: async (ctx) => {
    const answer = await fetch(CHANGED)
    const all = answer.ok ? await answer.json() : {}
    const changed = Object.fromEntries(Object.keys(USUAL).filter((id) => all[id]).map((id) => {
      const { on, before, after } = all[id]
      return [id, { on, before, after }]
    }))
    await ctx.runMutation(internal.holidays.hear, { changed })
  },
})
export const hear = internalMutation({
  args: { changed: v.record(v.string(), holiday) },
  handler: async (ctx, { changed }) => {
    const known = await ctx.db.query('holidays').first()
    if (known) await ctx.db.patch(known._id, { changed, heard: Date.now() })
  },
})

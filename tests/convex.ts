import { convexTest } from 'convex-test'
import schema from '../convex/schema'
import { CHALLENGES, HOLIDAYS, record, WEEK, weekAt } from '../src/core/weekly'

/** The game's database, in memory. */
export const database = () => convexTest(schema, import.meta.glob('../convex/**/*.*s'))
/** Put a challenge into it for the week that began `ago` weeks before this one. It can have other rules than now. */
export async function recorded(db: ReturnType<typeof database>, name: string, ago = 0, custom?: string) {
  const rule = [...CHALLENGES, ...HOLIDAYS].find((one) => one.name === name)!
  const week = record(weekAt(Date.now()) - ago * WEEK, { ...rule, ...(custom && { custom }) })
  await db.run((ctx) => ctx.db.insert('weeks', week))
  return week
}

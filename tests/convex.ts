import { convexTest } from 'convex-test'
import schema from '../convex/schema'

/** The game's database, in memory. */
export const database = () => convexTest(schema, import.meta.glob('../convex/**/*.*s'))

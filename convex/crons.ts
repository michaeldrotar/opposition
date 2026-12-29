import { cronJobs } from 'convex/server'
import { api } from './_generated/api'

const crons = cronJobs()
crons.weekly('begin the week', { dayOfWeek: 'sunday', hourUTC: 0, minuteUTC: 0 }, api.weeks.begin)
export default crons

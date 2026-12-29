import { cronJobs } from 'convex/server'
import { api } from './_generated/api'

const crons = cronJobs()
crons.weekly('begin the week', { dayOfWeek: 'monday', hourUTC: 10, minuteUTC: 0 }, api.weeks.begin)
export default crons

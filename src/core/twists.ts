import type { Rule } from './daily'

/** The rules of the events that are a game of their own. The game server reads them too, and it can't load `calendar.ts`. */
export const TWISTS = {
  eclipse: { name: 'Eclipse', about: 'The moon crosses the court and hides whatever passes behind it.', custom: 'event:eclipse' },
  snow: { name: 'First snow', about: 'Snow settles where the ball has not been. Deep drifts slow it down.', custom: 'ball:fast, event:snow' },
  perseids: { name: 'Perseids', about: 'Meteors streak across the court. Hit one and it becomes your ball.', custom: 'points:11, event:perseids' },
} satisfies Record<string, Rule>

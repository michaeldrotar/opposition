import type { Rule } from './weekly'

/** The rules of the holidays. */
export const TWISTS = {
  eclipse: { name: 'Eclipse', about: 'The moon crosses the court and hides whatever passes behind it.', custom: 'event:eclipse' },
  snow: { name: 'First snow', about: 'Snow settles where the ball has not been. Deep drifts slow it down.', custom: 'ball:135, event:snow' },
  perseids: { name: 'Perseids', about: 'Meteors streak across the court. Hit one and it becomes your ball.', custom: 'points:11, event:perseids' },
  midnight: { name: 'Midnight', about: 'Only the ball gives light, until a hit sets off a firework.', custom: 'light:ball, event:midnight' },
  moonbow: { name: 'Moonbow', about: 'A ball that flies into one end of the rainbow rides along it and leaves at the other.', custom: 'event:moonbow' },
} satisfies Record<string, Rule>

import type { Rule } from './weekly'

/** The rules of the holidays. */
export const TWISTS = {
  eclipse: { name: 'Eclipse', about: 'The moon hides the middle of the court and seldom slides off. Only a Lantern sees through it.', custom: 'event:eclipse' },
  snow: { name: 'First snow', about: 'The ball gathers snow, and gets bigger and slower. A boost knocks it off.', custom: 'ball:135, event:snow' },
  perseids: { name: 'Perseids', about: 'Meteors streak across the court. Hit one and it becomes your ball.', custom: 'points:11, event:perseids' },
  midnight: { name: 'Midnight', about: 'Only the ball gives light, until a hit sets off a firework.', custom: 'light:ball, event:midnight' },
  double: { name: 'Double star', about: 'Two balls circle each other as they fly, until a boost or a miss parts them.', custom: 'points:9, event:double' },
  harvest: { name: 'Harvest', about: 'The ball picks up ripe fruit and keeps it through every hit. Win the point to get it all.', custom: 'points:15, event:harvest' },
  starlings: { name: 'Starlings', about: 'The ball bounces off the eggs. Crack one open, and a starling makes your paddle longer.', custom: 'event:starlings' },
  moonbow: { name: 'Moonbow', about: 'A ball that flies into one end of the rainbow rides along it and leaves at the other.', custom: 'event:moonbow' },
} satisfies Record<string, Rule>

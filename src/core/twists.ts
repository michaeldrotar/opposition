import type { Rule } from './weekly'

/** The rules of the holiday weeks. `more` goes on from `about`. */
export const TWISTS = {
  eclipse: { name: 'Eclipse', about: 'The moon crosses the court and hides whatever passes behind it.', custom: 'event:eclipse', more: 'It hides balls, their landing marks and power-ups. With a Lantern you see through it.' },
  snow: { name: 'First snow', about: 'Snow settles where the ball has not been. Deep drifts slow it down.', custom: 'ball:135, event:snow', more: 'The ball leaves a track in it. Fresh tracks are fast, and drifts take up to 45% of its speed.' },
  perseids: { name: 'Perseids', about: 'Meteors streak across the court. Hit one and it becomes your ball.', custom: 'points:11, event:perseids', more: 'Every five seconds one flies towards each player. Missing it costs nothing, but once somebody returns it, it counts like any other ball.' },
  midnight: { name: 'Midnight', about: 'Only the ball gives light, until a hit sets off a firework.', custom: 'light:ball, event:midnight', more: 'It lights the court around it for almost two seconds, and more of it as the rally grows.' },
} satisfies Record<string, Rule & { more: string }>

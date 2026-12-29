/** Something that changes the court or the ball, to switch on in a custom game together with any others. */
export interface Mutator {
  name: string
  /** What it does, in one line. */
  about: string
  /** The same on an upright screen, where the top is on the left. */
  tall?: string
  /** What switches it on, in the text of a custom game. */
  custom: string
  /** The inside of a 24 × 24 drawing in lines. */
  icon: string
}

/** Another one needs only its line here, with a value in `custom.ts` and what that does in `termsOf`. */
export const MUTATORS = {
  wells: { name: 'Twin wells', about: 'Two dark stars bend every shot.', custom: 'stars:twin', icon: '<circle cx="7.500" cy="15.500" r="2.500"/><circle cx="16.500" cy="8.500" r="2.500"/><path d="M2 9c4-4 8-2 10 3s6 7 10 3"/>' },
  night: { name: 'Long night', about: 'Only the ball gives light.', custom: 'light:ball', icon: '<path d="M19.500 14.500A8 8 0 1 1 9.500 4.500a6.500 6.500 0 0 0 10 10z"/>' },
  open: { name: 'Open sky', about: 'No walls. Out the top, in at the bottom.', tall: 'No walls. Out on the left, in on the right.', custom: 'walls:off', icon: '<path d="M3 5h2.500M9 5h2M14 5h2M18.500 5H21M3 19h2.500M9 19h2M14 19h2M18.500 19H21M12 15.500V8.500M9.500 11L12 8.500l2.500 2.500"/>' },
  meteors: { name: 'Meteor shower', about: 'Small balls rain in. Return what you can.', custom: 'meteors:on', icon: '<circle cx="8.500" cy="16.500" r="2.500"/><path d="M11 14l8.500-8.500M7.500 11.500L13 6M14 17l5.500-5.500"/>' },
  gravity: { name: 'Low gravity', about: 'Everything arcs.', custom: 'gravity:low', icon: '<path d="M3 18C6 3.500 16 3.500 19.500 14.500"/><circle cx="20" cy="17.500" r="1.800"/>' },
  net: { name: 'Moving net', about: 'The centre line drifts, and power-ups go with it.', custom: 'net:drifts', icon: '<path d="M12 3v3M12 10.500v3M12 18v3M8 8.500L4.500 12L8 15.500M16 8.500l3.500 3.500l-3.500 3.500"/>' },
  spin: { name: 'Wild spin', about: 'Every shot bends twice as much.', custom: 'spin:wild', icon: '<path d="M12 12c0-2 3-2 3 .500s-3.500 4-6 2s-2-7.500 2.500-8.500S20 8.500 19.500 13.500S14 21 9.500 20"/>' },
} satisfies Record<string, Mutator>

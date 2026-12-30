/** Something that changes the court or the ball, to switch on in a custom game together with any others. */
export interface Anomaly {
  name: string
  /** What that means for somebody who has never played, on a court that lies or stands. */
  about: string
  /** What switches it on, in the text of a custom game. */
  custom: string
  /** The inside of a 24 × 24 drawing in lines. */
  icon: string
}

/** Another one needs only its line here, with a value in `custom.ts` and what that does in `termsOf`. */
export const ANOMALIES = {
  wells: { name: 'Twin wells', about: 'Two dark stars pull the ball towards them, so shots curve as they pass.', custom: 'stars:twin', icon: '<circle cx="7.500" cy="15.500" r="2.500"/><circle cx="16.500" cy="8.500" r="2.500"/><path d="M2 9c4-4 8-2 10 3s6 7 10 3"/>' },
  night: { name: 'Long night', about: 'It’s dark, except around the ball. No mark shows where it will land.', custom: 'light:ball', icon: '<path d="M19.500 14.500A8 8 0 1 1 9.500 4.500a6.500 6.500 0 0 0 10 10z"/>' },
  open: { name: 'Open sky', about: 'No walls. A ball that flies out there comes back in on the other side.', custom: 'walls:off', icon: '<path d="M3 5h2.500M9 5h2M14 5h2M18.500 5H21M3 19h2.500M9 19h2M14 19h2M18.500 19H21M12 15.500V8.500M9.500 11L12 8.500l2.500 2.500"/>' },
  meteors: { name: 'Meteor shower', about: 'Small extra balls rain in. Missing one is free, until somebody has hit it.', custom: 'meteors:on', icon: '<circle cx="8.500" cy="16.500" r="2.500"/><path d="M11 14l8.500-8.500M7.500 11.500L13 6M14 17l5.500-5.500"/>' },
  gravity: { name: 'Low gravity', about: 'The ball is pulled towards one wall, so every shot flies in a curve.', custom: 'gravity:low', icon: '<path d="M3 18C6 3.500 16 3.500 19.500 14.500"/><circle cx="20" cy="17.500" r="1.800"/>' },
  net: { name: 'Moving net', about: 'The centre line moves back and forth, and takes the power-ups with it.', custom: 'net:drifts', icon: '<path d="M12 3v3M12 10.500v3M12 18v3M8 8.500L4.500 12L8 15.500M16 8.500l3.500 3.500l-3.500 3.500"/>' },
  spin: { name: 'Wild spin', about: 'Moving your paddle as you hit curves the ball twice as much as usual.', custom: 'spin:wild', icon: '<path d="M12 12c0-2 3-2 3 .500s-3.500 4-6 2s-2-7.500 2.500-8.500S20 8.500 19.500 13.500S14 21 9.500 20"/>' },
  runaway: { name: 'Runaway', about: 'The ball gets much faster with every hit, until somebody misses.', custom: 'rally:fast', icon: '<circle cx="17" cy="12" r="3"/><path d="M11 8.500H6M10.500 12H2.500M11 15.500H6"/>' },
  shields: { name: 'Shields', about: 'A shield behind each player stops the first ball they miss in every point.', custom: 'shields:on', icon: '<path d="M12 3l7.500 3v5.500c0 4.500-3 7.500-7.500 9.500c-4.500-2-7.500-5-7.500-9.500V6z"/>' },
  zones: { name: 'Slow zones', about: 'Two drifting patches slow the ball down while it’s inside them.', custom: 'zones:slow', icon: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 2.650"/><path d="M9 7.500h6M9 16.500h6M9.500 7.500c0 3 5 6 5 9M14.500 7.500c0 3-5 6-5 9"/>' },
  twister: { name: 'Twister', about: 'A whirlwind roams the court and throws the ball in a new direction.', custom: 'twister:on', icon: '<path d="M4 5h16M6 9h12M8.500 13h8M11 17h4.500M12.500 21h1"/>' },
  chaos: { name: 'Chaos', about: 'One of the other anomalies at random for each point, announced before the serve.', custom: 'chaos:on', icon: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01"/>' },
} satisfies Record<string, Anomaly>

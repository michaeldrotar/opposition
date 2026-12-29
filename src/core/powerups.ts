/** Something that waits on the centre line and goes to whoever last hit the ball. */
interface PowerUp {
  name: string
  /** What it does, in one line. */
  about: string
  /** The same in a few words, for the court when somebody takes it. */
  told: string
  color: string
  /** The path of a drawing in lines, around 0 0 and for a ring of 18. The court draws the same shapes in light. */
  icon: string
}

/** Lines so close to each other that the shape is full. */
const dot = (x: number) => [2.4, 0.8].map((r) => `M${x - r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join('')

/** The order decides which one a match deals, so new ones go last. */
export const POWERUPS = {
  quicken: { name: 'Quicken', about: 'Your shots fly faster for a few hits.', told: 'faster shots', color: '#4dffc0', icon: 'M-7-7l7 7l-7 7M1-7l7 7l-7 7' },
  split: { name: 'Split', about: 'A second ball. Miss one and the other plays on.', told: 'extra ball', color: '#b373ff', icon: dot(-5.5) + dot(5.5) },
  charge: { name: 'Charge', about: 'Refills your stamina and your boost.', told: 'boost ready', color: '#ff9e26', icon: [6.6, 4.2, 1.8].map((r) => `M0 ${-r}l${r} ${r}l${-r} ${r}l${-r} ${-r}z`).join('') },
  lantern: { name: 'Lantern', about: 'See the true path of every spin.', told: 'true paths', color: '#ffe699', icon: `${dot(0)}M0-9v3M0 6v3M-9 0h3M6 0h3` },
  well: { name: 'Well', about: 'Gravity in midcourt bends every ball.', told: 'gravity at midcourt', color: '#7fb0ff', icon: `${dot(0)}M-9 0a9 9 0 0 1 9-9M9 0a9 9 0 0 1-9 9` },
  veil: { name: 'Veil', about: 'Your ball goes dark past the net.', told: 'dark past the net', color: '#ff86c6', icon: 'M3-8a8 8 0 1 0 0 16a6 8 0 0 1 0-16' },
} satisfies Record<string, PowerUp>

export type MoteKind = keyof typeof POWERUPS
export const KINDS = Object.keys(POWERUPS) as MoteKind[]
/** As it waits on the court, in a drawing of 24 × 24. */
export const ringed = (kind: MoteKind) => `<g transform="translate(12 12) scale(.6)" stroke-width="2.400"><circle r="18"/><path d="${POWERUPS[kind].icon}"/></g>`

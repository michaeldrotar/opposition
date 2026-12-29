/** What a holiday gives, to keep. */
export const COSMETICS = {
  firework: { name: 'Firework score burst', about: 'Fireworks go off when you score.' },
  corona: { name: 'Corona paddle', about: 'Your paddle burns like the edge of an eclipse.' },
  aurora: { name: 'Aurora trail', about: 'Your shots leave northern lights behind them.' },
  meteor: { name: 'Meteor ball', about: 'Your shots glow and throw sparks.' },
}
export type Cosmetic = keyof typeof COSMETICS

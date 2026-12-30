/** What a ball becomes that rolls through the snow of First snow: how much bigger than usual, and how much slower at its biggest. */
export const BIG = 0.055
const HEAVY = 0.4
/** How fast it gets there, in deep snow. The bigger it is already, the less it grows. */
const STICKY = 0.4

/** How much bigger a ball is that has rolled this `far` through snow this `deep`, from 0 to 1. */
export const rolled = (r: number, deep: number, far: number) => r + (BIG - r) * STICKY * deep * far
/** The share of its speed that a ball of this size keeps. */
export const weight = (r: number) => 1 - (HEAVY * r) / BIG

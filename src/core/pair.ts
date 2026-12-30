import { FACE, wave, type Ball, type Star } from './sim'

/**
 * Double star: two balls that circle each other. A match moves the middle between them like
 * any ball, and `turn` says how far around it they are. `far`: how far each is from the
 * middle. `spin`: how far they turn in a second. `late`: how far behind a paddle’s face
 * they part if it hasn’t caught both. `slow`: how fast the one flies that a boost leaves behind.
 */
export const PAIR = { far: 0.068, spin: 4.6, late: 0.05, slow: 0.85, apart: 0.6 }

/** How far each is from the middle across the court. A single ball is where it is. */
export const gapOf = (turn?: number) => (turn === undefined ? 0 : PAIR.far * wave(turn))
/** Where both are, or the only one. They line up with a paddle on their way to it, so that they get there together. */
export function bodiesOf({ x, y, dir, turn }: Pick<Ball, 'x' | 'y' | 'dir' | 'turn'>): Star[] {
  if (turn === undefined) return [{ x, y }]
  const along = dir * PAIR.far * wave(turn + Math.PI / 2) * Math.max(0, Math.min(1, (FACE - Math.abs(x)) * 5))
  const across = gapOf(turn)
  return [{ x: x + along, y: y + across }, { x: x - along, y: y - across }]
}

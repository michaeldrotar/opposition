import type { RGB } from 'stubworks/glow'

export { clamp, ease, mix, near, Particles, scale, TAU, Trail } from 'stubworks/glow'

export type Point = { x: number; y: number }
export const WHITE: RGB = [1, 1, 1]

const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')
/** Whether the player wants less motion. */
export const still = () => !!calm?.matches

/** The light of a colour such as `#9fc3ff`. */
export const light = (hex: string): RGB => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as unknown as RGB

/** A number from 0 to 1 that is always the same for `n`, and spreads out well. */
export const spread = (n: number) => (n * 0.618034) % 1
export const lerp = (from: number, to: number, k: number) => from + (to - from) * k
/** Where something is between the last two ticks. */
export const between = ({ x, y, px, py }: Point & { px: number; py: number }, k: number): Point => ({ x: lerp(px, x, k), y: lerp(py, y, k) })
/** The place this far from another one, at an angle. */
export const polar = (x: number, y: number, angle: number, far: number): [number, number] => [x + Math.cos(angle) * far, y + Math.sin(angle) * far]
/** One step to the side of the way from `p` to `q`. */
export function sideways(p: Point, q: Point): Point {
  const far = Math.hypot(q.x - p.x, q.y - p.y) || 1
  return { x: (p.y - q.y) / far, y: (q.x - p.x) / far }
}
/** Goes through a line from each place to the next. */
export function links<T>(line: T[], draw: (from: T, to: T, i: number) => void) { for (let i = 1; i < line.length; i++) draw(line[i - 1], line[i], i) }
/** Lets what passes get older, and drops what has been here for `life` seconds, or for as long as it lives. */
export function aged<T extends { t: number; life?: number }>(list: T[], dt: number, life = 0) {
  for (const one of list) one.t += dt
  return list.filter((one) => one.t < (one.life ?? life))
}

/** Stars, in front of what is drawn soft behind them. */
export const STARS = `void main(){
  vec2 p = vec2(uv.x * uRes.x, (1.-uv.y) * uRes.y);
  float s = dust(p/26., .06) + .8*dust(p/15. + 40., .036);
  o = vec4(soft(0).rgb + vec3(.75,.85,1.) * s * .55, 1.);
}`

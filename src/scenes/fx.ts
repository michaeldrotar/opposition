import type { RGB } from 'stubworks/glow'

export { clamp, ease, mix, near, Particles, scale, TAU, Trail } from 'stubworks/glow'

/** The light of a colour such as `#9fc3ff`. */
export const light = (hex: string): RGB => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as unknown as RGB

/** Stars, in front of what is drawn soft behind them. */
export const STARS = `void main(){
  vec2 p = vec2(uv.x * uRes.x, (1.-uv.y) * uRes.y);
  float s = dust(p/26., .06) + .8*dust(p/15. + 40., .036);
  o = vec4(soft(0).rgb + vec3(.75,.85,1.) * s * .55, 1.);
}`

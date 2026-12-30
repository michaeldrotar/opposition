/** The drawings of Double star, for the game and the front page. */
const TAU = Math.PI * 2

/**
 * The way that Venus goes around the Earth, a rose that takes it eight years: it circles the
 * sun 13 times and the Earth 8 times. `k` goes from 0 to 1 and back to the same place, and
 * the outermost point is 1 away from the middle.
 */
export function venus(k: number): [number, number] {
  const [v, e] = [k * 13 * TAU, k * 8 * TAU]
  return [(0.723 * Math.cos(v) - Math.cos(e)) / 1.723, (0.723 * Math.sin(v) - Math.sin(e)) / 1.723]
}
const path = (x: number, y: number, r: number, n = 420) => `M${Array.from({ length: n }, (_, i) => { const [u, v] = venus(i / n); return `${(x + u * r).toFixed(1)} ${(y + v * r).toFixed(1)}` }).join('L')}Z`
const star = (x: number, y: number, r: number, color: string) => `<circle cx="${x}" cy="${y}" r="${r * 2.4}" fill="${color}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`

/** Wide and low, with room for words on the left. */
export const valentine =
  `<defs><linearGradient id="blush" x2="1" y2="1"><stop stop-color="#4a0a34"/><stop offset=".55" stop-color="#b52a5a"/><stop offset="1" stop-color="#ff9d8f"/></linearGradient><radialGradient id="warm"><stop stop-color="#ffe3c2" stop-opacity=".9"/><stop offset="1" stop-color="#ff9d8f" stop-opacity="0"/></radialGradient></defs><rect width="480" height="120" fill="url(#blush)"/><circle cx="404" cy="60" r="92" fill="url(#warm)"/>` +
  `<path d="${path(404, 60, 54)}" fill="none" stroke="#fff3e6" stroke-width="1.300" stroke-linejoin="round"/>` +
  `<path d="M318 84C340 40 350 92 407 58" fill="none" stroke="#ff5f86" stroke-width="4" stroke-linecap="round"/><path d="M318 58C340 100 352 34 392 78" fill="none" stroke="#ffcf7a" stroke-width="4" stroke-linecap="round"/>` +
  star(407, 58, 5.5, '#ff5f86') + star(392, 78, 5.5, '#ffcf7a')

const ring = (n: number, out: number, size: number, turn: number, fill: string, line: string) =>
  Array.from({ length: n }, (_, i) => { const a = turn + (i * TAU) / n; return `<circle cx="${(30 + Math.cos(a) * out).toFixed(1)}" cy="${(30 + Math.sin(a) * out).toFixed(1)}" r="${size}" fill="${fill}" stroke="${line}" stroke-width="1.300"/>` }).join('')
/** A rose from above. */
export const rose = ring(5, 15.5, 10.5, -TAU / 4, '#c21f4e', '#ff8fa8') + ring(5, 9.5, 8.5, TAU / 4, '#e23c66', '#ffa9b8') + ring(3, 4, 5.5, 0, '#ff7486', '#ffd9c4') + '<circle cx="30" cy="30" r="2.600" fill="#fff0d8"/>'

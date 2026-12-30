import { randoms } from '../core/sim'

/** The drawing of First snow, for the game and the front page. */
const dice = randoms(12)
const dots = (n: number, f: () => [x: number, y: number, r: number], fill: string) => [...Array(n)].map(() => { const [x, y, r] = f(); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}"/>` }).join('')
/** Where the middle of the track is. */
const middle = (x: number) => 92 - 40 * Math.sin(((x - 60) / 420) * Math.PI * 0.62)
const side = (from: number, to: number, wide: (x: number) => number) =>
  [...Array(22)].map((_, i) => { const x = from + ((to - from) * i) / 21; return `${x.toFixed(1)} ${(middle(x) + wide(x) + 2.4 * (dice() - 0.5)).toFixed(1)}` }).join('L')
const wide = (x: number) => 4 + (27 * (x - 60)) / 330
const TRACK = `M${side(60, 392, (x) => -wide(x))}L${side(392, 60, wide)}Z`

/** A snowball that has uncovered the stars, wide and low, with room for words on the left. `falling` is the snow in front of it. */
export const scene = (falling: string) =>
  `<defs><linearGradient id="lying"><stop stop-color="#1d3a78"/><stop offset=".45" stop-color="#7ea3dc"/><stop offset=".75" stop-color="#e6f0fd"/></linearGradient><linearGradient id="cleared"><stop stop-color="#0b1440"/><stop offset=".6" stop-color="#2b1f63"/><stop offset="1" stop-color="#121c52"/></linearGradient><radialGradient id="packed" cx=".34" cy=".3" r=".8"><stop stop-color="#fff"/><stop offset=".5" stop-color="#e4effe"/><stop offset="1" stop-color="#6e96d2"/></radialGradient></defs><rect width="480" height="120" fill="url(#lying)"/>` +
  dots(46, () => [200 + 280 * dice(), 120 * dice(), 0.6 + 1.2 * dice()], 'rgba(255,255,255,.8)') +
  `<g transform="translate(26 0)"><path d="${TRACK}" fill="url(#cleared)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>` +
  dots(58, () => { const x = 110 + 270 * dice(); return [x, middle(x) + wide(x) * 1.6 * (dice() - 0.5), 0.4 + 0.9 * dice()] }, '#fff') +
  `<ellipse cx="402" cy="63" rx="38" ry="36" fill="#0c1a45" opacity=".4"/><circle cx="394" cy="54" r="36" fill="url(#packed)"/>` +
  [[380, 40, 6], [404, 34, 4.5], [398, 58, 7], [376, 66, 5], [416, 54, 4.5], [394, 79, 4], [413, 74, 3.5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#8fb2e4" opacity=".5"/><circle cx="${x + 1.4}" cy="${y + 1.6}" r="${r * 0.8}" fill="#f6faff" opacity=".75"/>`).join('') +
  [[442, 34, 5], [450, 66, 3.5], [438, 90, 4.5], [458, 48, 2.4], [430, 14, 3]].map(([x, y, r]) => `<circle cx="${x + 1.5}" cy="${y + 2}" r="${r}" fill="#0c1a45" opacity=".3"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#packed)"/>`).join('') +
  '</g>' +
  falling

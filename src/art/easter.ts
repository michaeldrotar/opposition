/** The drawings of Starlings, for the game and the front page. */

/** An egg around 0 0 that is about 2 high, and a bird that flies to the right, 110 wide. */
export const EGG = 'M0-1.12C.56-1.12.9-.3.9.18C.9.7.52 1 0 1S-.9.7-.9.18C-.9-.3-.56-1.12 0-1.12Z'
export const BIRD = 'M50-5L35-10C31-19 18-20 9-13C-6-8-24 1-54 11L-46 16L-58 22C-34 26 0 24 16 13C28 8 34 1 36-2Z'
export const WINGS = ['M16-8C16-30 6-50-10-62C-14-42-12-20-10 0Z', 'M10-6C-2-28-24-46-52-52C-42-32-36-10-20 6Z']

export const SHELLS = [
  { shell: '#5fd3e2', paint: '#fff6d6', also: '#ff7fa8', how: 'zigzag' },
  { shell: '#ffcf4d', paint: '#8a5cf0', also: '#fff6dd', how: 'dots' },
  { shell: '#ff8aa6', paint: '#fff0e2', also: '#ffd84a', how: 'bands' },
  { shell: '#ac90ff', paint: '#a5f5cf', also: '#fff3c4', how: 'zigzag' },
  { shell: '#74dfa2', paint: '#fff6d6', also: '#ff9a5c', how: 'dots' },
] as const

const egg = (x: number, y: number, r: number, turn: number, n: number, crack = false) => {
  const { shell, paint, also, how } = SHELLS[n]
  const zig = (at: number) => `M-1 ${at}${[...Array(8)].map((_, i) => `L${(-1 + (i + 0.5) / 4).toFixed(3)} ${at + (i % 2 ? 0.16 : -0.16)}`).join('')}L1 ${at}`
  const line = (d: string, color: string, wide: number) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${wide}"/>`
  const dots = (at: number, color: string) => [-0.7, -0.35, 0, 0.35, 0.7].map((u) => `<circle cx="${u}" cy="${at + 0.1 * (1 - u * u)}" r=".12" fill="${color}"/>`).join('')
  const drawn = how === 'zigzag' ? line(zig(0), paint, 0.12) + line('M-1 .45Q0 .7 1 .45M-1-.5Q0-.35 1-.5', also, 0.1) : how === 'dots' ? dots(-0.45, paint) + dots(0, also) + dots(0.42, paint) : line('M-1-.4Q0-.2 1-.4M-1 .5Q0 .75 1 .5', paint, 0.12) + line('M-1 .02Q0 .26 1 .02', also, 0.26)
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${r})"><clipPath id="egg${n}"><path d="${EGG}"/></clipPath><path d="${EGG}" fill="${shell}"/><g clip-path="url(#egg${n})">${drawn}<path d="M1.100-1.200V1.200H-1C.3 1.050.95.400.55-1.200Z" fill="#1b0b45" opacity=".28"/></g>${crack ? '<path d="M-.86-.1L-.5-.34L-.26.02L.06-.36L.3 0L.56-.32L.87-.06" fill="none" stroke="#fffbe0" stroke-width=".13" stroke-linejoin="round"/>' : ''}</g>`
}
const bird = (x: number, y: number, k: number, turn: number, color: string, wing = color) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${k})"><path d="${WINGS[0]}" fill="${wing}" opacity=".75"/><path d="${BIRD}" fill="${color}"/><path d="M50-5L35-10L36-2Z" fill="#ff9a3c"/><path d="${WINGS[1]}" fill="${wing}"/><circle cx="26" cy="-11" r="2.600" fill="#1c1240"/></g>`
const star = (x: number, y: number, r: number, color = '#ffe08a') => `<path transform="translate(${x} ${y}) scale(${r})" d="M0-1C.12-.25.25-.12 1 0C.25.12.12.25 0 1C-.12.25-.25.12-1 0C-.25-.12-.12-.25 0-1Z" fill="${color}"/>`

/** The sky through a broken shell, wide and low, with room for words on the left. */
export const SCENE =
  `<defs><linearGradient id="shell"><stop stop-color="#1f7f93"/><stop offset="1" stop-color="#a6ecef"/></linearGradient><radialGradient id="spring" cx=".6" cy=".55"><stop stop-color="#8a4fc0"/><stop offset="1" stop-color="#24104f"/></radialGradient></defs><rect width="480" height="120" fill="url(#shell)"/>` +
  [[232, 22, 2.4], [252, 88, 1.8], [220, 70, 1.4], [206, 104, 2.2], [246, 46, 1.2], [188, 36, 1.6], [470, 8, 2], [474, 112, 1.6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1b5f70" opacity=".7"/>`).join('') +
  `<path d="M286 0L266 20L282 36L258 58L280 74L264 96L288 120H466L454 100L472 82L456 60L474 40L458 22L466 0Z" fill="#f2fffb"/><path d="M292 0L274 20L290 37L267 58L288 75L273 96L296 120H458L447 100L464 82L448 60L466 40L450 22L458 0Z" fill="url(#spring)"/>` +
  [[300, 16, 3], [330, 104, 2.5], [440, 64, 3], [392, 12, 2.6], [310, 62, 2], [418, 108, 2]].map(([x, y, r]) => star(x, y, r, '#fff')).join('') +
  egg(334, 84, 21, -14, 1) + egg(424, 34, 19, 14, 2) + egg(404, 92, 15, 10, 0) + bird(356, 40, 0.62, -12, '#fff3d0', '#ffd98a')

/** The companion that it earns. */
export const GIFT = bird(31, 36, 0.52, -10, '#fff6dc', '#ffd46b') + star(9, 45, 5) + star(17, 53, 3.4) + star(50, 13, 4) + star(5, 34, 2.6)

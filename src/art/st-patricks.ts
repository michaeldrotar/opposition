/** The drawings for St. Patrick’s Day, for `art.ts`: a rainbow at night over a lake, which makes a whole circle of it. */
const COLORS = ['#ff5a4d', '#ffa53a', '#f5e04a', '#4fe28c', '#3db8ff', '#5b74ff', '#9a68ff']
const bows = (x: number, y: number, r: number, wide: number, sweep: 0 | 1) => COLORS.map((color, i) => { const q = r - i * wide; return `<path d="M${x - q} ${y}A${q} ${q} 0 0 ${sweep} ${x + q} ${y}" stroke="${color}" stroke-width="${wide + 0.4}" fill="none"/>` }).join('')
const STARS = [[262, 16], [300, 40], [318, 12], [468, 18], [226, 34], [398, 44], [176, 20], [440, 8], [286, 66]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${0.7 + (i % 3) * 0.4}" fill="#eafff0" opacity=".85"/>`).join('')

export const RAINBOW_SCENE =
  `<defs><linearGradient id="dew" x2="0" y2="1"><stop stop-color="#03171a"/><stop offset="1" stop-color="#17705a"/></linearGradient><linearGradient id="lough" x2="0" y2="1"><stop stop-color="#1a7a60"/><stop offset="1" stop-color="#042a26"/></linearGradient></defs><rect width="480" height="120" fill="url(#dew)"/>${STARS}` +
  `${bows(398, 84, 72, 3.4, 1)}<path d="M0 84V70Q70 52 150 72T300 74Q330 62 372 78T480 62V84Z" fill="#0a4a34"/><path d="M452 70V44L456 37L460 44V72Z" fill="#052b22"/><path d="M0 84V80Q120 70 240 82T480 72V84Z" fill="#052b22"/>` +
  `<rect y="84" width="480" height="36" fill="url(#lough)"/><g opacity=".42">${bows(398, 84, 72, 3.4, 0)}</g><path d="M330 98H440M352 108H420M250 93H300" stroke="#c9ffe2" stroke-width="1" opacity=".35"/><circle cx="398" cy="66" r="6.500" fill="#ffc531"/><circle cx="398" cy="66" r="3" fill="#fff6d6"/>`

/** A shot off a wall, and what springs up there. */
export const RAINBOW_GIFT = `<g transform="translate(0 9)">${bows(30, 38, 26, 2.5, 1)}</g><path d="M3 49H57" stroke="#cfe2ff" stroke-width="3" stroke-linecap="round"/><path d="M12 21L30 44L45 22" stroke="#fff" stroke-width="2.200" stroke-dasharray="1 4.500" stroke-linecap="round" fill="none"/><circle cx="47" cy="19" r="5" fill="#fff"/>`

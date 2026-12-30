import { randoms } from './core/sim'
import type { Cosmetic } from './core/holidays'
import { rose, valentine } from './art-valentines'
import * as easter from './art/easter'
import { RAINBOW_GIFT, RAINBOW_SCENE } from './art/st-patricks'

/** The drawings that a holiday is known by, for the game and the front page. */
const dice = randoms(9)
const many = (n: number, f: (x: number, y: number, r: number) => string) => [...Array(n)].map(() => f(dice() * 480, dice() * 120, dice())).join('')
const dots = (n: number, color: string, size: number, low = 120) => many(n, (x, y, r) => `<circle cx="${x.toFixed(1)}" cy="${((y * low) / 120).toFixed(1)}" r="${(0.4 + r * size).toFixed(1)}" fill="${color}" opacity="${(0.4 + r * 0.6).toFixed(1)}"/>`)
const rays = (x: number, y: number, r: number, n: number, color: string) =>
  [...Array(n)].map((_, i) => {
    const a = (i * 2 * Math.PI) / n
    const k = r * (i % 2 ? 1 : 0.74)
    const at = (d: number) => `${(x + Math.cos(a) * d).toFixed(1)} ${(y + Math.sin(a) * d).toFixed(1)}`
    return `<path d="M${at(k * 0.32)}L${at(k)}" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/><circle cx="${at(k * 1.18).split(' ')[0]}" cy="${at(k * 1.18).split(' ')[1]}" r="1.7" fill="#fff"/>`
  }).join('')
const bat = (x: number, y: number, k: number) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 3C-3-1-5 1-7-2C-12-5-19-4-24 1C-19 0-17 3-16 6C-12 3-8 5-6 9C-4 6-1 7 0 10C1 7 4 6 6 9C8 5 12 3 16 6C17 3 19 0 24 1C19-4 12-5 7-2C5 1 3-1 0 3Z" fill="#0b0302"/>`
const leaf = (x: number, y: number, k: number, turn: number, color: string) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${k})" d="M0 12L.8 4L6 5L5 2.500L10-1.500L8-2.500L8.500-5.500L5-4.500L4-6L2-3.500L2.500-9L0-12L-2.500-9L-2-3.500L-4-6L-5-4.500L-8.500-5.500L-8-2.500L-10-1.500L-5 2.500L-6 5L-.8 4Z" fill="${color}"/>`
/** Fruit with a stalk and a leaf. `more` is whatever else belongs to it. */
const fruit = (x: number, y: number, r: number, color: string, more = '') => `<g transform="translate(${x} ${y}) scale(${r / 10})"><path d="M0-9Q1-13 3-14" stroke="#5d7a2c" stroke-width="1.600" fill="none"/><path d="M2-12Q8-17 12-12Q7-8 2-12" fill="#8fb548"/><circle r="10" fill="${color}"/><circle cx="-3.500" cy="-3.500" r="2" fill="#fff" opacity=".7"/>${more}</g>`
const fir = (x: number, y: number, k: number) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-40L11-24H6L15-11H8L19 3H-19L-8-11H-15L-6-24H-11ZM-3 3H3V9H-3Z" fill="#0c2f33"/>`

/** Wide and low, with room for words on the left. */
const SCENES: Record<Cosmetic, string> = {
  corona:
    `<defs><radialGradient id="corona"><stop offset=".5" stop-color="#ffdf9e"/><stop offset=".58" stop-color="#ff9a35"/><stop offset=".74" stop-color="#d8430f" stop-opacity=".6"/><stop offset="1" stop-color="#8a1c05" stop-opacity="0"/></radialGradient><linearGradient id="dusk"><stop stop-color="#2a0a05"/><stop offset="1" stop-color="#7a240a"/></linearGradient></defs><rect width="480" height="120" fill="url(#dusk)"/>` +
    dots(26, '#ffb65c', 1.1) + `<circle cx="396" cy="56" r="88" fill="url(#corona)"/><circle cx="396" cy="56" r="45" fill="#080201"/>` +
    bat(300, 30, 0.8) + bat(452, 22, 0.6) + bat(330, 74, 0.5) + `<path d="M0 120V112Q60 104 130 112T270 108T400 113T480 104V120Z" fill="#0b0302"/>`,
  aurora:
    `<defs><linearGradient id="night" x2="0" y2="1"><stop stop-color="#071a3a"/><stop offset="1" stop-color="#1f5b7d"/></linearGradient><linearGradient id="side"><stop offset=".3" stop-color="#000"/><stop offset=".65" stop-color="#fff"/></linearGradient><linearGradient id="curtain" x2="0" y2="1"><stop stop-color="#a47bff" stop-opacity="0"/><stop offset=".5" stop-color="#7f8cff" stop-opacity=".55"/><stop offset="1" stop-color="#4dffc3"/></linearGradient></defs><rect width="480" height="120" fill="url(#night)"/><mask id="fades"><rect width="480" height="120" fill="url(#side)"/></mask><g mask="url(#fades)"><path d="M130 14C240-10 270 30 330 6S430 14 480-6V46C430 66 400 42 340 58S250 34 130 62Z" fill="url(#curtain)" opacity=".8"/><path d="M130 40C310 12 350 44 400 24S460 32 480 22V66C450 78 400 62 360 78S300 60 130 80Z" fill="url(#curtain)" opacity=".6"/></g>` +
    fir(420, 100, 1.05) + fir(452, 104, 0.75) + fir(388, 104, 0.6) + `<path d="M0 108C70 96 150 112 240 102S390 94 480 104V120H0Z" fill="#f1f8ff"/><path d="M0 116C120 106 260 120 480 112V120H0Z" fill="#bfdcf0"/>` + dots(46, '#fff', 1.7, 104),
  firework:
    `<defs><linearGradient id="late" x2="1" y2="1"><stop stop-color="#0a0a2a"/><stop offset="1" stop-color="#321048"/></linearGradient></defs><rect width="480" height="120" fill="url(#late)"/>` +
    dots(30, '#fff', 0.8) + rays(404, 48, 46, 20, '#ffd46b') + rays(322, 34, 26, 16, '#ff7fc4') + rays(456, 92, 24, 16, '#5cf0e0') + rays(340, 90, 17, 12, '#a99bff'),
  meteor:
    `<defs><linearGradient id="dark" x2="1" y2="1"><stop stop-color="#0c1040"/><stop offset="1" stop-color="#6b3f96"/></linearGradient><linearGradient id="tail" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#ffd98a" stop-opacity="0"/><stop offset="1" stop-color="#fff3cf"/></linearGradient></defs><rect width="480" height="120" fill="url(#dark)"/>` +
    dots(56, '#fff', 0.9) + [[470, 4, 120, 4], [380, -14, 84, 2.6], [482, 52, 78, 3], [330, 14, 50, 2]].map(([x, y, l, r]) => `<path d="M${x} ${y}L${x - l - r * 0.6} ${y + l * 0.55 - r}L${x - l + r * 0.6} ${y + l * 0.55 + r}Z" fill="url(#tail)"/><circle cx="${x - l}" cy="${y + l * 0.55}" r="${r}" fill="#fff"/>`).join('') +
    `<path d="M0 120V108L70 100L150 112L240 96L330 111L410 98L480 107V120Z" fill="#0a0722"/>`,
  rose: valentine,
  leaves:
    `<defs><linearGradient id="gold" x2="0" y2="1"><stop stop-color="#0a2830"/><stop offset=".55" stop-color="#2f5a55"/><stop offset="1" stop-color="#e6b667"/></linearGradient></defs><rect width="480" height="120" fill="url(#gold)"/>` +
    dots(30, '#fff6d8', 0.8, 60) + `<circle cx="404" cy="372" r="290" fill="#fbf0d9"/><circle cx="404" cy="372" r="283" fill="none" stroke="#d9a441" stroke-width="2"/>` +
    `<path d="M196 96Q300 10 432 46" stroke="#ffe9ad" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/><circle cx="436" cy="48" r="7" fill="#fff"/>` +
    fruit(405, 37, 9, '#e23a34') + fruit(372, 33, 10, '#8d4bd0', '<path d="M-17 5Q0 14 17-5" stroke="#ffe2a0" stroke-width="2.200" fill="none"/>') + fruit(336, 38, 9, '#c8cf3e') + fruit(300, 48, 9, '#f0a53a', '<path d="M-9-3H9M-9.500 3H9.500" stroke="#a8551a" stroke-width="1.800"/>') +
    leaf(250, 30, 0.8, -30, '#d9632b') + leaf(462, 88, 0.9, 25, '#c23b2e') + leaf(224, 84, 0.6, 50, '#e8a93c'),
  starling: easter.SCENE,
  rainbow: RAINBOW_SCENE,
}
/** A picture of the holiday that gives this, behind some words. */
export const sceneOf = (cosmetic: Cosmetic) => `<svg class="scene" viewBox="0 0 480 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">${SCENES[cosmetic]}</svg>`

const flames = [...Array(9)].map((_, i) => { const y = 14 + i * 4.5; const long = 9 + (i % 3) * 4 + (i % 2) * 3; return `<path d="M23 ${y - 4}Q${23 - long * 0.5} ${y - 2} ${23 - long} ${y + (i - 4) * 1.6}Q${23 - long * 0.4} ${y + 3} 23 ${y + 4}Z"/>` }).join('')
/** What each reward looks like, on its own. */
const GIFTS: Record<Cosmetic, string> = {
  corona: `<g fill="#ff7a1f" opacity=".95">${flames}</g><g fill="#ffd28a" transform="translate(9.200 0) scale(.6 1)">${flames}</g><rect x="22" y="9" width="7" height="46" rx="3.500" fill="#fff4de"/><circle cx="48" cy="30" r="4.500" fill="#fff"/>`,
  aurora: `<g fill="none" stroke-linecap="round"><path d="M4 42Q24 58 50 24" stroke="#fff" stroke-width="2.500"/><path d="M4 36Q22 51 46 20" stroke="#4dffc3" stroke-width="5" opacity=".9"/><path d="M4 29Q20 43 41 15" stroke="#7f8cff" stroke-width="5" opacity=".7"/><path d="M5 22Q18 34 35 11" stroke="#b07bff" stroke-width="5" opacity=".5"/><path d="M7 49Q27 64 54 31" stroke="#4dffc3" stroke-width="4" opacity=".6"/></g><circle cx="51" cy="23" r="5.500" fill="#fff"/>`,
  firework: `<svg viewBox="0 0 100 100">${rays(50, 50, 40, 18, '#ffd46b')}${rays(50, 50, 20, 9, '#ff7fc4')}</svg>`,
  meteor: `<path d="M4 8L48 38L40 47Z" fill="#ffb347" opacity=".55"/><path d="M14 18L47 39L41 46Z" fill="#ffe3a3"/><g fill="#ffd46b"><circle cx="12" cy="26" r="1.800"/><circle cx="24" cy="14" r="1.600"/><circle cx="22" cy="37" r="1.500"/><circle cx="35" cy="21" r="1.700"/><circle cx="33" cy="47" r="1.500"/><circle cx="5" cy="17" r="1.200"/></g><circle cx="46" cy="44" r="9.500" fill="#ffb347"/><circle cx="46" cy="44" r="6" fill="#fff"/>`,
  rose,
  leaves: `<rect x="6" y="7" width="7" height="46" rx="3.500" fill="#fff4de"/><path d="M18 47Q30 52 34 42M17 22Q24 8 38 12" stroke="#ffd98a" stroke-width="1.600" fill="none" stroke-linecap="round" opacity=".7"/>${leaf(28, 29, 0.95, 20, '#e8762c')}${leaf(46, 17, 0.75, -35, '#d93a30')}${leaf(45, 43, 0.8, 70, '#f0b23c')}`,
  starling: easter.GIFT,
  rainbow: RAINBOW_GIFT,
}
export const giftOf = (cosmetic: Cosmetic) => `<svg class="gift" viewBox="0 0 60 60" aria-hidden="true">${GIFTS[cosmetic]}</svg>`

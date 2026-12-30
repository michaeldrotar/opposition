import { ANOMALIES, type Anomaly } from './anomalies'
import { TWISTS } from './twists'

/** A drawing in lines, 24 high and `width` wide, or 24. What is `more` or `less` than usual, or `none`, has that class. `odd`: it stands for an anomaly. */
export interface Icon { draw: string; width?: number; odd?: boolean }
/** So many stacked arrows beside a drawing: up for more, down for less. */
const by = (draw: string, steps: number): Icon => {
  const n = Math.abs(steps)
  const arrows = Array.from({ length: n }, (_, i) => { const y = 12 + (i - (n - 1) / 2) * 5; return steps > 0 ? `M25 ${y + 2}l4-4l4 4` : `M25 ${y - 2}l4 4l4-4` })
  return { draw: `${draw}<path class="${steps > 0 ? 'more' : 'less'}" d="${arrows.join('')}"/>`, width: 35 }
}
const count = (draw: string, n: number, usual: number, x = 20): Icon =>
  ({ draw: `${draw}<text${n === usual ? '' : ` class="${n > usual ? 'more' : 'less'}"`} x="${x}" y="17.500" font-size="16" font-weight="600">${n}</text>`, width: x + 10 * `${n}`.length })
/** What is left out has a cross beside it, so that it can still be told what it is. */
const without = (draw: string): Icon => ({ draw: `${draw}<path class="none" d="M26 8.500l7 7M33 8.500l-7 7"/>`, width: 35 })

const FLAG = '<path d="M5 21.500V3h12l-3 4.500l3 4.500H5"/>'
const BALL = '<circle cx="15.500" cy="12" r="5"/><path d="M7 7.500H3.500M7.500 12H1.500M7 16.500H3.500"/>'
const PADDLE = '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M8 17.500V20M12 17.500V22.500M16 17.500V20"/>'
/** As long as it is next to the usual one, with a measure beside it. */
const long = (length: number) => `<rect x="5" y="${12 - length / 2}" width="6" height="${length}" rx="3"/><path d="M15 ${12 - length / 2}h5M15 ${12 + length / 2}h5M17.500 ${12 - length / 2}v${length}"/>`
/** A battery with so much in it. */
const filled = (width: number) => `<rect x="2" y="6.500" width="17" height="11" rx="2.500"/><path d="M22 10.500v3"/><rect x="5" y="9.500" width="${width}" height="5" rx="1" fill="currentColor" stroke="none"/>`
const BOLT = '<path d="M13 2L4.500 13.500H11L9.500 22L18 10.500H11.500z"/>'
const STAMINA = 'Moving uses up stamina. At zero, your paddle stops for a moment.'
const BOOST = 'A boost is a quick dash that makes your shot stronger.'
const LIGHTS = 'Lights on the centre line help whoever sends the ball through them.'
const RING = '<circle cx="12" cy="12" r="9.500"/><path d="M12 6.500c.6 3.700 1.800 4.900 5.500 5.500c-3.700.6-4.900 1.800-5.500 5.500c-.6-3.700-1.800-4.900-5.500-5.500c3.700-.6 4.900-1.800 5.500-5.500z"/>'

/**
 * What a custom game can change. Each choice has a value, what it says on the screen
 * where the rules are set, and what the change is called and drawn as elsewhere, and what
 * it means where that name doesn’t say enough. `normal` is how the standard game is played,
 * and is drawn as `draw`. Numbers for speeds and sizes are percentages of that. The values
 * are counted, so keep them the same.
 */
type Choice = readonly [value: string, text: string, told?: string, icon?: Icon, about?: string]
const points: Choice[] = Array.from({ length: 13 }, (_, i) => i + 3).map((n) => [n === 7 ? 'normal' : `${n}`, `${n}`, `First to ${n}`, count(FLAG, n, 7)])
const anomaly = <V extends string>(value: V, { name, icon, about }: Anomaly) => ({ label: name, draw: icon, choices: [['normal', 'Off'], [value, 'On', name, { draw: icon, odd: true }, about]] }) as const

export const OPTIONS = {
  points: { label: 'Points to win', draw: FLAG, choices: points },
  ball: { label: 'Ball speed', draw: BALL, choices: [['60', 'Very slow', 'Very slow ball', by(BALL, -2)], ['80', 'Slow', 'Slow ball', by(BALL, -1)], ['normal', 'Normal'], ['135', 'Fast', 'Fast ball', by(BALL, 1)], ['165', 'Very fast', 'Very fast ball', by(BALL, 2)], ['200', 'Extreme', 'Extreme ball', by(BALL, 3)]] },
  rally: anomaly('fast', ANOMALIES.runaway),
  paddle: { label: 'Paddle speed', draw: PADDLE, choices: [['70', 'Slow', 'Slow paddles', by(PADDLE, -1)], ['normal', 'Normal'], ['200', 'Fast', 'Fast paddles', by(PADDLE, 1)]] },
  size: { label: 'Paddle size', draw: long(14), choices: [['60', 'Very small', 'Very small paddles', by(long(8), -2)], ['80', 'Small', 'Small paddles', by(long(11), -1)], ['normal', 'Normal'], ['130', 'Large', 'Large paddles', by(long(17), 1)], ['160', 'Very large', 'Very large paddles', by(long(20), 2)]] },
  stamina: { label: 'Stamina', draw: filled(8), choices: [['half', 'Half', 'Half the stamina', by(filled(5), -1), `${STAMINA} Here it runs out twice as fast.`], ['normal', 'Normal', undefined, undefined, STAMINA], ['double', 'Double', 'Double stamina', by(filled(11), 1), `${STAMINA} Here it lasts twice as long.`], ['off', 'Never tires', 'Paddles never tire', { draw: `${filled(11)}<path class="more" d="M32 12c-1.600-2-2.700-2.700-4-2.700a2.700 2.700 0 0 0 0 5.400c1.300 0 2.400-.7 4-2.700s2.700-2.700 4-2.700a2.700 2.700 0 0 1 0 5.400c-1.300 0-2.400-.7-4-2.700z"/>`, width: 40 }, 'Moving uses up no stamina, so your paddle never has to stop and rest.']] },
  boosts: { label: 'Boosts', draw: BOLT, choices: [['0', 'None', 'No boosts', without(BOLT), 'You can’t dash to the ball or hit it extra hard.'], ['normal', 'One', undefined, undefined, BOOST], ['2', 'Two', 'Two boosts in store', count(BOLT, 2, 1), `${BOOST} You can save up two instead of one.`], ['3', 'Three', 'Three boosts in store', count(BOLT, 3, 1), `${BOOST} You can save up three instead of one.`]] },
  spin: anomaly('wild', ANOMALIES.spin),
  powerups: { label: 'Power-ups', draw: RING, choices: [['off', 'Off', 'No power-ups', without(RING), 'There are no lights on the centre line that help whoever sends the ball through them.'], ['half', 'Half', 'Half the power-ups', by(RING, -1), `${LIGHTS} Here there are half as many.`], ['normal', 'Normal', undefined, undefined, LIGHTS], ['double', 'Double', 'Double power-ups', by(RING, 1), `${LIGHTS} Here there are twice as many.`]] },
  stars: anomaly('twin', ANOMALIES.wells),
  light: anomaly('ball', ANOMALIES.night),
  walls: anomaly('off', ANOMALIES.open),
  meteors: anomaly('on', ANOMALIES.meteors),
  gravity: anomaly('low', ANOMALIES.gravity),
  net: anomaly('drifts', ANOMALIES.net),
  zones: anomaly('slow', ANOMALIES.zones),
  twister: anomaly('on', ANOMALIES.twister),
  shields: anomaly('on', ANOMALIES.shields),
  chaos: anomaly('on', ANOMALIES.chaos),
  /** Only for a holiday. */
  event: { label: 'Event', draw: '', choices: [['normal', 'None'], ['eclipse', TWISTS.eclipse.name], ['snow', TWISTS.snow.name], ['perseids', TWISTS.perseids.name], ['midnight', TWISTS.midnight.name], ['double', TWISTS.double.name], ['harvest', TWISTS.harvest.name], ['moonbow', TWISTS.moonbow.name], ['starlings', TWISTS.starlings.name]] },
} as const

export type Option = keyof typeof OPTIONS
export type Options = { [K in Option]: (typeof OPTIONS)[K]['choices'][number][0] }
/** The order in the text of a game. */
const KEYS = Object.keys(OPTIONS) as Option[]
export const BASICS = ['points', 'ball', 'paddle', 'size', 'stamina', 'boosts', 'powerups'] as const satisfies Option[]
export const choicesOf = (key: Option): readonly Choice[] => OPTIONS[key].choices

/** One choice, as option and value. */
export type Part = [key: Option, value: string]
/** What switches an anomaly on. */
export const partOf = ({ custom }: Anomaly) => custom.split(':') as Part
const ODD = Object.values<Anomaly>(ANOMALIES).map((a) => partOf(a)[0])
/** The order on every screen. */
export const SHOWN: Option[] = [...BASICS, ...ODD]

/** Without power-ups, none can go with the net. */
export const moot = (o: Options): Option[] => (o.powerups === 'off' ? ['net'] : [])

/** Options from text such as `stamina:off, ball:135`. Whatever it leaves out or gets wrong is `normal`. */
export function readOptions(text = ''): Options {
  const o = Object.fromEntries(KEYS.map((key) => [key, 'normal'])) as Record<Option, string>
  for (const part of text.split(', ')) {
    const [key, value] = part.split(':') as Part
    if (KEYS.includes(key) && choicesOf(key).some(([v]) => v === value)) o[key] = value
  }
  return o as Options
}
/** Every choice that is not `normal`, as text. */
export const writeOptions = (o: Options) => KEYS.filter((key) => o[key] !== 'normal').map((key) => `${key}:${o[key]}`).join(', ')
/** Only the choices that make a difference. The same game always has the same text, and the standard game has none. */
export const customOf = (text?: string) => {
  const o = readOptions(text)
  return writeOptions({ ...o, ...Object.fromEntries(moot(o).map((key) => [key, 'normal'])) })
}
/** The same without what only a holiday has. */
export const madeOf = (text?: string) => customOf(writeOptions({ ...readOptions(text), event: 'normal' }))

export interface Change { name: string; icon: Icon; about?: string }
const ALL: Change = { name: 'Absolute chaos', about: 'Every anomaly at once: dark stars, meteors, a twister, no walls and more.', icon: { draw: '<path d="M12 1.500l2.300 5l5.100-1.900l-1.900 5.100l5 2.300l-5 2.300l1.900 5.100l-5.100-1.900l-2.300 5l-2.300-5l-5.100 1.900l1.900-5.100l-5-2.300l5-2.300l-1.900-5.100l5.100 1.900z"/><path d="M12 12h.01"/>', odd: true } }
/** What some choices are called and drawn as, in the order on every screen. All anomalies together are one, also without Chaos, which has nothing left to pick then. */
export function toldOf(parts: Part[]): Change[] {
  const chosen = new Map(parts)
  const all = ODD.every((key) => chosen.has(key) || key === 'chaos')
  return [...SHOWN.filter((key) => chosen.has(key) && !(all && ODD.includes(key))).map((key) => {
    const [, text, name = `${OPTIONS[key].label}: ${text.toLowerCase()}`, icon = { draw: OPTIONS[key].draw }, about] = choicesOf(key).find(([value]) => value === chosen.get(key))!
    return { name, icon, about }
  }), ...(all ? [ALL] : [])]
}
/** What a game changes about the standard one. */
export const changesOf = (text?: string) => {
  const o = readOptions(customOf(text))
  return toldOf(SHOWN.filter((key) => o[key] !== 'normal').map((key) => [key, o[key]]))
}
export const describe = (text?: string) => changesOf(text).map(({ name }) => name)

import { ANOMALIES, type Anomaly } from './anomalies'
import { KINDS, POWERUPS, ringed, type MoteKind } from './powerups'
import { TWISTS } from './twists'

/** A drawing in lines, 24 high and `width` wide, or 24. */
export interface Icon { draw: string; width?: number; color?: string }
/** So many stacked arrows beside a drawing: up for more, down for less. */
const by = (draw: string, steps: number): Icon => {
  const n = Math.abs(steps)
  const arrows = Array.from({ length: n }, (_, i) => { const y = 12 + (i - (n - 1) / 2) * 5; return steps > 0 ? `M25 ${y + 2}l4-4l4 4` : `M25 ${y - 2}l4 4l4-4` })
  return { draw: `${draw}<path d="${arrows.join('')}"/>`, width: 35 }
}
const count = (draw: string, n: number, x: number): Icon =>
  ({ draw: `${draw}<text x="${x}" y="17.500" font-size="16" font-weight="600" fill="currentColor" stroke="none">${n}</text>`, width: x + 10 * `${n}`.length })
/** What is left out has a cross beside it, so that it can still be told what it is. */
const without = (draw: string, color?: string): Icon => ({ draw: `${draw}<path d="M26 8.500l7 7M33 8.500l-7 7" stroke="#ff9c8a" stroke-width="2.200"/>`, width: 35, color })

const FLAG = '<path d="M5 21.500V3h12l-3 4.500l3 4.500H5"/>'
const BALL = '<circle cx="15.500" cy="12" r="5"/><path d="M7 7.500H3.500M7.500 12H1.500M7 16.500H3.500"/>'
const PADDLE = '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M8 17.500V20M12 17.500V22.500M16 17.500V20"/>'
/** As long as it is next to the usual one, with a measure beside it. */
const long = (length: number) => `<rect x="5" y="${12 - length / 2}" width="6" height="${length}" rx="3"/><path d="M15 ${12 - length / 2}h5M15 ${12 + length / 2}h5M17.500 ${12 - length / 2}v${length}"/>`
/** A battery with so much in it. */
const filled = (width: number) => `<rect x="2" y="6.500" width="17" height="11" rx="2.500"/><path d="M22 10.500v3"/><rect x="5" y="9.500" width="${width}" height="5" rx="1" fill="currentColor" stroke="none"/>`
const BOLT = '<path d="M13 2L4.500 13.500H11L9.500 22L18 10.500H11.500z"/>'
const RING = '<circle cx="12" cy="12" r="9.500"/><path d="M12 6.500c.6 3.700 1.800 4.900 5.500 5.500c-3.700.6-4.900 1.800-5.500 5.500c-.6-3.700-1.800-4.900-5.500-5.500c3.700-.6 4.900-1.800 5.500-5.500z"/>'

/**
 * What a custom game can change. Each choice has a value, what it says on the screen
 * where the rules are set, and what the change is called and drawn as elsewhere. `normal`
 * is how the standard game is played. Numbers for speeds and sizes are percentages of
 * that. The values are counted, so keep them the same.
 */
type Choice = readonly [value: string, text: string, told?: string, icon?: Icon]
const points: Choice[] = Array.from({ length: 13 }, (_, i) => (i === 4 ? ['normal', 'First to 7'] : [`${i + 3}`, `First to ${i + 3}`, `First to ${i + 3}`, count(FLAG, i + 3, 20)]))
const anomaly = <V extends string>(value: V, { name, icon }: Anomaly) => ({ label: name, choices: [['normal', 'Off'], [value, 'On', name, { draw: icon }]] }) as const
/** A kind of power-up, to have or to leave out. */
const kind = (id: MoteKind) => ({ label: POWERUPS[id].name, choices: [['normal', 'On'], ['off', 'Off', `No ${POWERUPS[id].name}`, without(ringed(id), POWERUPS[id].color)]] }) as const

export const OPTIONS = {
  points: { label: 'Points to win', choices: points },
  ball: { label: 'Ball speed', choices: [['60', 'Very slow', 'Very slow ball', by(BALL, -2)], ['80', 'Slow', 'Slow ball', by(BALL, -1)], ['normal', 'Normal'], ['135', 'Fast', 'Fast ball', by(BALL, 1)], ['165', 'Very fast', 'Very fast ball', by(BALL, 2)], ['200', 'Extreme', 'Extreme ball', by(BALL, 3)]] },
  rally: anomaly('fast', ANOMALIES.runaway),
  paddle: { label: 'Paddle speed', choices: [['70', 'Slow', 'Slow paddles', by(PADDLE, -1)], ['normal', 'Normal'], ['200', 'Fast', 'Fast paddles', by(PADDLE, 1)]] },
  size: { label: 'Paddle size', choices: [['60', 'Very small', 'Very small paddles', by(long(8), -2)], ['80', 'Small', 'Small paddles', by(long(11), -1)], ['normal', 'Normal'], ['130', 'Large', 'Large paddles', by(long(17), 1)], ['160', 'Very large', 'Very large paddles', by(long(20), 2)]] },
  stamina: { label: 'Stamina', choices: [['half', 'Half', 'Half the stamina', by(filled(5), -1)], ['normal', 'Normal'], ['double', 'Double', 'Double stamina', by(filled(11), 1)], ['off', 'Never tires', 'Paddles never tire', { draw: `${filled(11)}<path d="M32 12c-1.600-2-2.700-2.700-4-2.700a2.700 2.700 0 0 0 0 5.400c1.300 0 2.400-.7 4-2.700s2.700-2.700 4-2.700a2.700 2.700 0 0 1 0 5.400c-1.300 0-2.400-.7-4-2.700z"/>`, width: 40 }]] },
  bursts: { label: 'Bursts', choices: [['0', 'None', 'No bursts', without(BOLT)], ['normal', 'One'], ['2', 'Two', 'Two bursts in store', count(BOLT, 2, 20)], ['3', 'Three', 'Three bursts in store', count(BOLT, 3, 20)]] },
  spin: anomaly('wild', ANOMALIES.spin),
  powerups: { label: 'Power-ups', choices: [['off', 'Off', 'No power-ups', without(RING)], ['rare', 'Rare', 'Rare power-ups', by(RING, -1)], ['normal', 'Normal'], ['often', 'Often', 'Frequent power-ups', by(RING, 1)]] },
  quicken: kind('quicken'),
  split: kind('split'),
  charge: kind('charge'),
  lantern: kind('lantern'),
  well: kind('well'),
  veil: kind('veil'),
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
  /** Only for the weekly challenge, in the week of the holiday. */
  event: { label: 'Event', choices: [['normal', 'None'], ['eclipse', TWISTS.eclipse.name], ['snow', TWISTS.snow.name], ['perseids', TWISTS.perseids.name], ['midnight', TWISTS.midnight.name]] },
} as const

export type Option = keyof typeof OPTIONS
export type Options = { [K in Option]: (typeof OPTIONS)[K]['choices'][number][0] }
const KEYS = Object.keys(OPTIONS) as Option[]
export const BASICS = ['points', 'ball', 'paddle', 'size', 'stamina', 'bursts'] as const satisfies Option[]
/** The order in which the changes of a game are shown. The text has its own. */
const SHOWN = [...new Set<Option>([...BASICS, 'powerups', ...KINDS, ...KEYS])]
export const choicesOf = (key: Option): readonly Choice[] => OPTIONS[key].choices

/** Choices that make no difference next to the others. */
export function moot(o: Options): Option[] {
  const idle: Option[] = o.stamina === 'off' && o.bursts === '0' ? ['charge'] : []
  const none = o.powerups === 'off' || KINDS.every((kind) => o[kind] === 'off' || idle.includes(kind))
  return none ? [...KINDS, 'net'] : idle
}

/** Options from text such as `stamina:off, ball:135`. Whatever it leaves out or gets wrong is `normal`. */
export function readOptions(text = ''): Options {
  const o = Object.fromEntries(KEYS.map((key) => [key, 'normal'])) as Record<Option, string>
  for (const part of text.split(', ')) {
    const [key, value] = part.split(':') as [Option, string]
    if (KEYS.includes(key) && choicesOf(key).some(([v]) => v === value)) o[key] = value
  }
  return o as Options
}
/** Every choice that is not `normal`, as text. */
export const writeOptions = (o: Options) => KEYS.filter((key) => o[key] !== 'normal').map((key) => `${key}:${o[key]}`).join(', ')
/** Only the choices that make a difference. The same game always has the same text, and the standard game has none. */
export const customOf = (text?: string) => {
  const o = readOptions(text)
  const idle = moot(o)
  return writeOptions({ ...o, ...Object.fromEntries(idle.map((key) => [key, 'normal'])), ...(idle.includes('net') && { powerups: 'off' }) })
}
/** The same without what only the weekly challenge has, for a game that somebody makes. */
export const madeOf = (text?: string) => customOf(writeOptions({ ...readOptions(text), event: 'normal' }))
/** What each change is called and drawn as. None for the standard game. */
export function changesOf(text?: string) {
  const o = readOptions(customOf(text))
  return SHOWN.flatMap((key) => {
    const [, , name, icon] = choicesOf(key).find(([value]) => value === o[key])!
    return name && icon ? [{ name, icon }] : []
  })
}
export const describe = (text?: string) => changesOf(text).map(({ name }) => name)

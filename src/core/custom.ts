import { MUTATORS, type Mutator } from './mutators'
import { KINDS, POWERUPS, type MoteKind } from './powerups'
import { TWISTS } from './twists'

/**
 * What a custom game can change. Each choice has a value, what the screen says while it
 * is chosen, and what the change is called elsewhere. `normal` is how the standard game is
 * played. Numbers for speeds and sizes are percentages of that. The values are counted, so
 * keep them the same.
 */
type Choice = readonly [value: string, text: string, told?: string]
const points: Choice[] = Array.from({ length: 13 }, (_, i) => (i === 4 ? ['normal', 'First to 7'] : [`${i + 3}`, `First to ${i + 3}`, `First to ${i + 3}`]))
const anomaly = <V extends string>(value: V, { name }: Mutator) => ({ label: name, choices: [['normal', 'Off'], [value, 'On', name]] }) as const
/** A kind of power-up, to have or to leave out. */
const kind = (id: MoteKind) => ({ label: POWERUPS[id].name, choices: [['normal', 'On'], ['off', 'Off', `No ${POWERUPS[id].name}`]] }) as const
const event = <E extends keyof typeof TWISTS>(id: E) => [id, TWISTS[id].name, TWISTS[id].name] as const

export const OPTIONS = {
  points: { label: 'Points to win', choices: points },
  ball: { label: 'Ball speed', choices: [['60', 'Very slow', 'Very slow ball'], ['80', 'Slow', 'Slow ball'], ['normal', 'Normal'], ['115', 'Brisk', 'Brisk ball'], ['135', 'Fast', 'Fast ball'], ['165', 'Very fast', 'Very fast ball'], ['200', 'Extreme', 'Extreme ball']] },
  rally: anomaly('fast', MUTATORS.runaway),
  paddle: { label: 'Paddle speed', choices: [['normal', 'Normal'], ['150', 'Quick', 'Quick paddles'], ['200', 'Fast', 'Fast paddles'], ['300', 'Very fast', 'Very fast paddles'], ['500', 'Extreme', 'Extreme paddles'], ['800', 'Like your hand', 'Paddles as fast as your hand']] },
  size: { label: 'Paddle size', choices: [['60', 'Very small', 'Very small paddles'], ['80', 'Small', 'Small paddles'], ['normal', 'Normal'], ['130', 'Large', 'Large paddles'], ['160', 'Very large', 'Very large paddles']] },
  stamina: { label: 'Stamina', choices: [['half', 'Half', 'Half the stamina'], ['normal', 'Normal'], ['double', 'Double', 'Double stamina'], ['off', 'Never tires', 'Paddles never tire']] },
  bursts: { label: 'Bursts', choices: [['0', 'None', 'No bursts'], ['normal', 'One'], ['2', 'Two in store', 'Two bursts in store'], ['3', 'Three in store', 'Three bursts in store']] },
  spin: anomaly('wild', MUTATORS.spin),
  powerups: { label: 'Power-ups', choices: [['off', 'Off', 'No power-ups'], ['rare', 'Rare', 'Rare power-ups'], ['normal', 'Normal'], ['often', 'Often', 'Frequent power-ups']] },
  quicken: kind('quicken'),
  split: kind('split'),
  charge: kind('charge'),
  lantern: kind('lantern'),
  well: kind('well'),
  veil: kind('veil'),
  stars: anomaly('twin', MUTATORS.wells),
  light: anomaly('ball', MUTATORS.night),
  walls: anomaly('off', MUTATORS.open),
  meteors: anomaly('on', MUTATORS.meteors),
  gravity: anomaly('low', MUTATORS.gravity),
  net: anomaly('drifts', MUTATORS.net),
  zones: anomaly('slow', MUTATORS.zones),
  twister: anomaly('on', MUTATORS.twister),
  shields: anomaly('on', MUTATORS.shields),
  chaos: anomaly('on', MUTATORS.chaos),
  /** Not on the screen, because these are played in the weekly challenge. */
  event: { label: 'Event', choices: [['normal', 'None'], event('eclipse'), event('snow'), event('perseids'), event('midnight')] },
} as const

export type Option = keyof typeof OPTIONS
export type Options = { [K in Option]: (typeof OPTIONS)[K]['choices'][number][0] }
const KEYS = Object.keys(OPTIONS) as Option[]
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
/** Each change, for people to read. None for the standard game. */
export function describe(text?: string) {
  const o = readOptions(customOf(text))
  return KEYS.flatMap((key) => choicesOf(key).find(([value]) => value === o[key])?.[2] ?? [])
}

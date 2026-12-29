/**
 * What a custom game can change. Each choice has a value, what the screen says while it
 * is chosen, and what the change is called elsewhere. `normal` is how the standard game is
 * played. Numbers for speeds and sizes are percentages of that. The values are counted, so
 * keep them the same.
 */
type Choice = readonly [value: string, text: string, told?: string]
const points: Choice[] = Array.from({ length: 13 }, (_, i) => (i === 4 ? ['normal', 'First to 7'] : [`${i + 3}`, `First to ${i + 3}`, `First to ${i + 3}`]))

export const OPTIONS = {
  points: { label: 'Points to win', choices: points },
  ball: { label: 'Ball speed', choices: [['60', 'Very slow', 'Very slow ball'], ['80', 'Slow', 'Slow ball'], ['normal', 'Normal'], ['115', 'Brisk', 'Brisk ball'], ['135', 'Fast', 'Fast ball'], ['165', 'Very fast', 'Very fast ball'], ['200', 'Extreme', 'Extreme ball']] },
  /** On the screen, this is a mutator. */
  rally: { label: 'Long rallies speed up', choices: [['normal', 'Normally'], ['fast', 'Quickly', 'Runaway']] },
  paddle: { label: 'Paddle speed', choices: [['normal', 'Normal'], ['150', 'Quick', 'Quick paddles'], ['200', 'Fast', 'Fast paddles'], ['300', 'Very fast', 'Very fast paddles'], ['500', 'Extreme', 'Extreme paddles'], ['800', 'Like your hand', 'Paddles as fast as your hand']] },
  size: { label: 'Paddle size', choices: [['60', 'Very small', 'Very small paddles'], ['80', 'Small', 'Small paddles'], ['normal', 'Normal'], ['130', 'Large', 'Large paddles'], ['160', 'Very large', 'Very large paddles']] },
  stamina: { label: 'Stamina', choices: [['half', 'Half', 'Half the stamina'], ['normal', 'Normal'], ['double', 'Double', 'Double stamina'], ['off', 'Never tires', 'Paddles never tire']] },
  bursts: { label: 'Bursts', choices: [['0', 'None', 'No bursts'], ['normal', 'One'], ['2', 'Two in store', 'Two bursts in store'], ['3', 'Three in store', 'Three bursts in store']] },
  spin: { label: 'Spin', choices: [['normal', 'Normal'], ['wild', 'Wild', 'Wild spin']] },
  powerups: { label: 'Power-ups', choices: [['off', 'Off', 'No power-ups'], ['rare', 'Rare', 'Rare power-ups'], ['normal', 'Normal'], ['often', 'Often', 'Frequent power-ups']] },
  quicken: { label: 'Quicken', choices: [['normal', 'On'], ['off', 'Off', 'No Quicken']] },
  split: { label: 'Split', choices: [['normal', 'On'], ['off', 'Off', 'No Split']] },
  charge: { label: 'Charge', choices: [['normal', 'On'], ['off', 'Off', 'No Charge']] },
  lantern: { label: 'Lantern', choices: [['normal', 'On'], ['off', 'Off', 'No Lantern']] },
  well: { label: 'Well', choices: [['normal', 'On'], ['off', 'Off', 'No Well']] },
  veil: { label: 'Veil', choices: [['normal', 'On'], ['off', 'Off', 'No Veil']] },
  stars: { label: 'Dark stars', choices: [['normal', 'None'], ['twin', 'Two', 'Twin wells']] },
  light: { label: 'Light', choices: [['normal', 'Normal'], ['ball', 'Only the ball', 'Long night']] },
  walls: { label: 'Walls', choices: [['normal', 'On'], ['off', 'Off', 'Open sky']] },
  meteors: { label: 'Meteors', choices: [['normal', 'None'], ['on', 'Shower', 'Meteor shower']] },
  gravity: { label: 'Gravity', choices: [['normal', 'None'], ['low', 'Low', 'Low gravity']] },
  net: { label: 'Centre line', choices: [['normal', 'Still'], ['drifts', 'Drifts', 'Moving net']] },
  zones: { label: 'Slow zones', choices: [['normal', 'None'], ['slow', 'Two', 'Slow zones']] },
  twister: { label: 'Twister', choices: [['normal', 'None'], ['on', 'One', 'Twister']] },
  shields: { label: 'Shields', choices: [['normal', 'None'], ['on', 'One each', 'Shields']] },
  chaos: { label: 'Chaos', choices: [['normal', 'Off'], ['on', 'On', 'Chaos']] },
  /** Not on the screen, because these are played in the weekly challenge. */
  event: { label: 'Event', choices: [['normal', 'None'], ['eclipse', 'Eclipse', 'Eclipse'], ['snow', 'First snow', 'First snow'], ['perseids', 'Perseids', 'Perseids'], ['midnight', 'Midnight', 'Midnight']] },
} as const

export type Option = keyof typeof OPTIONS
export type Options = { [K in Option]: (typeof OPTIONS)[K]['choices'][number][0] }
const KEYS = Object.keys(OPTIONS) as Option[]
/** Each kind of power-up, to have or to leave out. */
export const KINDS = ['quicken', 'split', 'charge', 'lantern', 'well', 'veil'] as const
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

/**
 * What a custom game can change. Each choice has a value, what its button says, and
 * what the change is called elsewhere. `normal` is how the standard game is played.
 * The values are counted, so keep them the same.
 */
export const OPTIONS = {
  points: { label: 'Points to win', choices: [['3', '3', 'First to 3'], ['5', '5', 'First to 5'], ['normal', '7'], ['11', '11', 'First to 11'], ['15', '15', 'First to 15']] },
  time: { label: 'Time limit', choices: [['normal', 'None'], ['1', '1 min', '1 minute'], ['2', '2 min', '2 minutes'], ['3', '3 min', '3 minutes'], ['5', '5 min', '5 minutes']] },
  ball: { label: 'Ball speed', choices: [['slow', 'Slow', 'Slow ball'], ['normal', 'Normal'], ['fast', 'Fast', 'Fast ball'], ['faster', 'Very fast', 'Very fast ball']] },
  rally: { label: 'Long rallies speed up', choices: [['off', 'Never', 'Steady rallies'], ['normal', 'Normally'], ['fast', 'Quickly', 'Rallies speed up quickly']] },
  balls: { label: 'Balls', choices: [['normal', '1'], ['2', '2', 'Two balls'], ['3', '3', 'Three balls']] },
  spin: { label: 'Spin', choices: [['off', 'Off', 'No spin'], ['normal', 'Normal'], ['wild', 'Wild', 'Wild spin']] },
  paddle: { label: 'Paddle speed', choices: [['normal', 'Normal'], ['fast', 'Fast', 'Fast paddles'], ['free', 'Follows you', 'Paddles follow your hand']] },
  size: { label: 'Paddle size', choices: [['small', 'Small', 'Small paddles'], ['normal', 'Normal'], ['large', 'Large', 'Large paddles']] },
  stamina: { label: 'Stamina', choices: [['normal', 'On'], ['half', 'Half', 'Half the stamina'], ['off', 'Off', 'No stamina']] },
  burst: { label: 'Burst', choices: [['off', 'Off', 'No burst'], ['normal', 'Normal'], ['double', 'Twice', 'Twice the bursts'], ['fast', 'Quick refill', 'Quick bursts']] },
  quicken: { label: 'Quicken', choices: [['normal', 'On'], ['off', 'Off', 'No Quicken']] },
  split: { label: 'Split', choices: [['normal', 'On'], ['off', 'Off', 'No Split']] },
  charge: { label: 'Charge', choices: [['normal', 'On'], ['off', 'Off', 'No Charge']] },
  lantern: { label: 'Lantern', choices: [['normal', 'On'], ['off', 'Off', 'No Lantern']] },
  well: { label: 'Well', choices: [['normal', 'On'], ['off', 'Off', 'No Well']] },
  veil: { label: 'Veil', choices: [['normal', 'On'], ['off', 'Off', 'No Veil']] },
  often: { label: 'Power-ups appear', choices: [['rare', 'Rarely', 'Rare power-ups'], ['normal', 'Normally'], ['often', 'Often', 'Frequent power-ups']] },
  guide: { label: 'Landing marks', choices: [['normal', 'On'], ['off', 'Off', 'No landing marks']] },
  stars: { label: 'Dark stars', choices: [['normal', 'None'], ['twin', 'Two', 'Twin wells']] },
  light: { label: 'Light', choices: [['normal', 'Normal'], ['ball', 'Only the ball', 'Long night']] },
  walls: { label: 'Walls', choices: [['normal', 'On'], ['off', 'Off', 'Open sky']] },
  meteors: { label: 'Meteors', choices: [['normal', 'None'], ['on', 'Shower', 'Meteor shower']] },
  gravity: { label: 'Gravity', choices: [['normal', 'None'], ['low', 'Low', 'Low gravity']] },
  growth: { label: 'Ball size', choices: [['normal', 'Normal'], ['grows', 'Grows with every hit', 'Snowball']] },
  net: { label: 'Centre line', choices: [['normal', 'Still'], ['drifts', 'Drifts', 'Moving net']] },
  /** Not on the Custom game screen: Together is a game of its own. */
  mode: { label: 'Kind of game', choices: [['normal', 'Against each other'], ['together', 'Together', 'Together']] },
  /** Not on the screen for custom games, because these are played while they are on. */
  event: { label: 'Event', choices: [['normal', 'None'], ['eclipse', 'Eclipse', 'Eclipse'], ['snow', 'First snow', 'First snow'], ['perseids', 'Perseids', 'Perseids']] },
} as const
/** The text of a game of Together. It has no other choices, so that every rally can be compared. */
export const TOGETHER = 'mode:together'

export type Option = keyof typeof OPTIONS
export type Options = { [K in Option]: (typeof OPTIONS)[K]['choices'][number][0] }
const KEYS = Object.keys(OPTIONS) as Option[]
const choicesOf = (key: Option): readonly (readonly [value: string, text: string, told?: string])[] => OPTIONS[key].choices

/** Choices that make no difference next to the others. */
export function moot(o: Options): Option[] {
  const tires = o.stamina !== 'off' && o.paddle !== 'free'
  const empty = !tires && o.burst === 'off'
  // The marks would be a light of their own.
  const night = o.light === 'ball'
  // With landing marks on, a Lantern only adds what spin, a Well or a Veil would keep from them.
  const plain = o.guide === 'normal' && !night && o.spin === 'off' && o.well === 'off' && o.veil === 'off'
  const idle: Option[] = [...(empty ? ['charge' as const] : []), ...(plain ? ['lantern' as const] : [])]
  const none = (['quicken', 'split', 'charge', 'lantern', 'well', 'veil'] as const).every((kind) => o[kind] === 'off' || idle.includes(kind))
  return [...(o.paddle === 'free' ? ['stamina' as const] : []), ...(night ? ['guide' as const] : []), ...idle, ...(none ? ['often' as const, 'net' as const] : [])]
}

/** Options from text such as `stamina:off, ball:fast`. Whatever it leaves out or gets wrong is `normal`. */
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
  if (o.mode === 'together') return TOGETHER
  return writeOptions({ ...o, ...Object.fromEntries(moot(o).map((key) => [key, 'normal'])) })
}
/** Each change, for people to read. None for the standard game. */
export function describe(text?: string) {
  const o = readOptions(customOf(text))
  return KEYS.flatMap((key) => choicesOf(key).find(([value]) => value === o[key])?.[2] ?? [])
}

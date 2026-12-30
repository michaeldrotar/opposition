import type { Cosmetic } from './holidays'
import { madeOf } from './custom'
import { LEVELS } from './bots'
import { isName, randomName } from '../net/names'

/** What the game keeps for a player. `cosmetics` holds the ones that were earned, and whether each is turned on. `won` and `lost` are the results against each AI. */
export interface Saved {
  name: string
  level: number
  sound: boolean
  stopOnLift: boolean
  burstLeft: boolean
  rumble: boolean
  taught: string[]
  favorites: string[]
  recent: string[]
  won: number[]
  lost: number[]
  cosmetics: Partial<Record<Cosmetic, boolean>>
}
const none = () => LEVELS.map(() => 0)
export const blank = (): Saved => ({ name: randomName(), level: 0, sound: true, stopOnLift: false, burstLeft: false, rumble: true, taught: [], favorites: [], recent: [], won: none(), lost: none(), cosmetics: {} })

/** How many settings of custom games are kept. */
export const RECENT = 10
export const FAVORITES = 200

const PLAIN = ['name', 'level', 'sound', 'stopOnLift', 'burstLeft', 'rumble'] as const
/** What a player has changed on one device. It leaves alone whatever else has changed on another. Results and new rewards are never in it. */
export interface Changes extends Partial<Pick<Saved, (typeof PLAIN)[number] | 'taught' | 'recent' | 'cosmetics'>> { star?: string[]; unstar?: string[] }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const without = (texts: string[], others: string[]) => texts.filter((text) => !others.includes(text))
/** What it takes to get from one to the other. Empty if they are the same. */
export function changesFrom(from: Saved, to: Saved): Changes {
  const lists = {
    taught: without(to.taught, from.taught),
    star: without(to.favorites, from.favorites),
    unstar: without(from.favorites, to.favorites),
    recent: same(from.recent, to.recent) ? [] : to.recent,
  }
  const cosmetics = Object.entries(to.cosmetics).filter(([c, on]) => (from.cosmetics[c as Cosmetic] ?? on) !== on)
  return {
    ...Object.fromEntries(PLAIN.filter((key) => from[key] !== to[key]).map((key) => [key, to[key]])),
    ...Object.fromEntries(Object.entries(lists).filter(([, texts]) => texts.length)),
    ...(cosmetics.length && { cosmetics: Object.fromEntries(cosmetics) }),
  }
}

const once = (texts: string[]) => [...new Set(texts)]
const rules = (texts: string[] = []) => once(texts.map((text) => madeOf(text))).filter(Boolean)
/** Make the changes, as far as they make sense. A reward that was never earned can’t be turned on. */
export function change(saved: Saved, changes: Changes): Saved {
  const { name, level, taught = [], cosmetics = {} } = changes
  const star = rules(changes.star)
  const favorites = [...star, ...without(saved.favorites, [...star, ...rules(changes.unstar)])].slice(0, FAVORITES)
  return {
    ...saved,
    ...Object.fromEntries(PLAIN.filter((key) => changes[key] !== undefined).map((key) => [key, changes[key]])),
    name: isName(name) ? name : saved.name,
    level: level !== undefined && LEVELS[level] ? level : saved.level,
    taught: once([...saved.taught, ...taught.filter((id) => id.length < 20)]).slice(0, 20),
    favorites,
    recent: without(once([...rules(changes.recent), ...saved.recent]), favorites).slice(0, RECENT),
    cosmetics: Object.fromEntries(Object.entries(saved.cosmetics).map(([c, on]) => [c, cosmetics[c as Cosmetic] ?? on])),
  }
}

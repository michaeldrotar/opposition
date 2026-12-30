import { COSMETICS, type Cosmetic } from './holidays'
import { madeOf } from './custom'
import { LEVELS } from './bots'
import { isName, randomName } from '../net/names'

/** What the game keeps for a player. `cosmetics` holds the ones that were earned, and whether each is turned on. `won` and `lost` are the results against each AI. */
export interface Saved {
  name: string
  level: number
  sound: boolean
  followMouse: boolean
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
export const blank = (): Saved => ({ name: randomName(), level: 0, sound: true, followMouse: true, stopOnLift: false, burstLeft: false, rumble: true, taught: [], favorites: [], recent: [], won: none(), lost: none(), cosmetics: {} })

/** Things that were kept before the game had some setting get the usual one. */
export const whole = (saved: Partial<Saved>): Saved => ({ ...blank(), ...saved })

/** How many settings of custom games are kept. */
export const RECENT = 10
export const FAVORITES = 200
/** How many results against one AI are counted. */
const MOST = 100_000

const PLAIN = ['name', 'level', 'sound', 'followMouse', 'stopOnLift', 'burstLeft', 'rumble'] as const
/** What a player has changed on one device. It leaves alone whatever else has changed on another. `won` and `lost` are how many came on top. */
export interface Changes extends Partial<Pick<Saved, (typeof PLAIN)[number] | 'taught' | 'recent' | 'won' | 'lost' | 'cosmetics'>> { star?: string[]; unstar?: string[] }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const without = (texts: string[], others: string[]) => texts.filter((text) => !others.includes(text))
/** What it takes to get from one to the other. Empty if they are the same. */
export function changesFrom(from: Saved, to: Saved): Changes {
  const lists = {
    taught: without(to.taught, from.taught),
    star: without(to.favorites, from.favorites),
    unstar: without(from.favorites, to.favorites),
    recent: same(from.recent, to.recent) ? [] : to.recent,
    won: to.won.map((n, i) => n - (from.won[i] ?? 0)),
    lost: to.lost.map((n, i) => n - (from.lost[i] ?? 0)),
  }
  const cosmetics = Object.entries(to.cosmetics).filter(([c, on]) => from.cosmetics[c as Cosmetic] !== on)
  return {
    ...Object.fromEntries(PLAIN.filter((key) => from[key] !== to[key]).map((key) => [key, to[key]])),
    ...Object.fromEntries(Object.entries(lists).filter(([, list]) => list.some(Boolean))),
    ...(cosmetics.length && { cosmetics: Object.fromEntries(cosmetics) }),
  }
}

const once = (texts: string[]) => [...new Set(texts)]
const rules = (texts: string[] = []) => once(texts.map((text) => madeOf(text))).filter(Boolean)
const add = (results: number[], more: number[] = []) => LEVELS.map((_, i) => Math.min(MOST, (results[i] ?? 0) + Math.max(0, Math.floor(more[i]) || 0)))
/** Make the changes, as far as they make sense. */
export function change(saved: Saved, changes: Changes): Saved {
  const { name, level, taught = [] } = changes
  const cosmetics = { ...saved.cosmetics, ...changes.cosmetics }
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
    won: add(saved.won, changes.won),
    lost: add(saved.lost, changes.lost),
    cosmetics: Object.fromEntries((Object.keys(COSMETICS) as Cosmetic[]).filter((c) => c in cosmetics).map((c) => [c, cosmetics[c]])),
  }
}
/** Add what a guest had to an account. Where only one can stay, that is the account’s. */
export const join = (saved: Saved, guest: Changes) => change(change(blank(), guest), { ...saved, star: saved.favorites })

import { COSMETICS, type Cosmetic } from './holidays'
import { madeOf } from './custom'
import { LEVELS } from './bots'
import { isName, randomName } from '../net/names'

/** What the game keeps for a player. `cosmetics` holds the ones that were earned, and whether each is turned on. `won` and `lost` are the results against each AI. */
export interface Saved {
  name: string
  level: number
  taught: string[]
  favorites: string[]
  recent: string[]
  won: number[]
  lost: number[]
  cosmetics: Partial<Record<Cosmetic, boolean>>
  /** Favorites with something in them that this version doesn't know. A newer one takes them in again. */
  unread?: string[]
}
const none = () => LEVELS.map(() => 0)
export const blank = (): Saved => ({ name: randomName(), level: 0, taught: [], favorites: [], recent: [], won: none(), lost: none(), cosmetics: {} })

/** How many settings of custom games are kept. */
const RECENT = 10
const FAVORITES = 200
/** How many results against one AI are counted. */
const MOST = 100_000

const PLAIN = ['name', 'level'] as const
/** What a player has changed on one device. It leaves alone whatever else has changed on another. `won` and `lost` are how many came on top. */
export interface Changes extends Partial<Pick<Saved, (typeof PLAIN)[number] | 'taught' | 'recent' | 'won' | 'lost' | 'cosmetics'>> { star?: string[]; unstar?: string[] }

/** What each device has set for itself, and how that usually is. Versions of the game from before that still send it to the account with the rest, and expect it back. */
export const SETTINGS = { sound: true, followMouse: true, stopOnLift: false, burstLeft: false, rumble: true }
export type Settings = typeof SETTINGS
/** Those that something has, and that make sense. */
export const settingsOf = (it: unknown) => Object.fromEntries(Object.entries(fieldsOf(it)).filter(([key, on]) => Object.hasOwn(SETTINGS, key) && typeof on === 'boolean')) as Partial<Settings>
/** All but those. */
export const progressOf = (saved: Saved) => Object.fromEntries(Object.entries(saved).filter(([key]) => !Object.hasOwn(SETTINGS, key))) as unknown as Saved

const fieldsOf = (it: unknown) => (it && typeof it === 'object' ? it : {}) as Record<string, unknown>
const textsOf = (list: unknown[]) => list.filter((text) => typeof text === 'string')
/** What a newer version of the game keeps and this one doesn't know. The copy that is played offline may be older than what was kept last. */
const beyond = (it: unknown, known: object) => Object.fromEntries(Object.entries(fieldsOf(it)).filter(([key]) => !(key in known) && key !== 'custom'))
/** One count for every AI, also for those that came after the list was kept, or that only a newer version has. */
const countsOf = (list: unknown, usual: number[]): number[] => Array.isArray(list) ? [...usual, ...list.slice(usual.length).map(() => 0)].map((n, i) => i >= list.length ? 0 : Number.isFinite(list[i]) ? list[i] : n) : usual
const wornOf = (it: unknown) => Object.fromEntries(Object.entries(fieldsOf(it)).filter(([, on]) => typeof on === 'boolean'))
/** What was kept, with the usual in place of whatever is missing or can't be right. It may be from before the game had some setting or AI. */
export function whole(kept: unknown, usual = blank()): Saved {
  const { star, unstar, ...known } = sane(kept)
  const { favorites, won, lost } = fieldsOf(kept)
  return {
    ...usual,
    ...known,
    name: isName(known.name) ? known.name : usual.name,
    level: isLevel(known.level) ? known.level : usual.level,
    favorites: Array.isArray(favorites) ? textsOf(favorites) : usual.favorites,
    won: countsOf(won, usual.won),
    lost: countsOf(lost, usual.lost),
  }
}
const isLevel = (level: unknown): level is number => typeof level === 'number' && level in LEVELS
/** The changes without whatever is of the wrong kind, so that it doesn't keep the rest from being saved. */
export function sane(changes: unknown): Changes {
  const it = fieldsOf(changes), usual = blank()
  const lists = (['taught', 'recent', 'star', 'unstar'] as const).filter((key) => Array.isArray(it[key]))
  return {
    ...beyond(it, { ...usual, star: 0, unstar: 0 }),
    ...Object.fromEntries(PLAIN.filter((key) => typeof it[key] === typeof usual[key]).map((key) => [key, it[key]])),
    ...Object.fromEntries(lists.map((key) => [key, textsOf(it[key] as unknown[])])),
    ...Object.fromEntries((['won', 'lost'] as const).filter((key) => Array.isArray(it[key])).map((key) => [key, countsOf(it[key], none())])),
    ...(!!it.cosmetics && typeof it.cosmetics === 'object' && { cosmetics: wornOf(it.cosmetics) }),
  }
}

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
const add = (results: number[], more: number[] = []) => [...LEVELS.map((_, i) => Math.min(MOST, (results[i] ?? 0) + Math.max(0, Math.floor(more[i]) || 0))), ...results.slice(LEVELS.length)]
/** Make the changes, as far as they make sense. */
export function change(saved: Saved, changes: Changes): Saved {
  const { name, level, taught = [] } = changes
  const star = rules(changes.star)
  const favorites = [...star, ...without(saved.favorites, [...star, ...rules(changes.unstar)])].slice(0, FAVORITES)
  return {
    ...saved,
    ...Object.fromEntries(PLAIN.filter((key) => changes[key] !== undefined).map((key) => [key, changes[key]])),
    name: isName(name) ? name : saved.name,
    level: isLevel(level) ? level : saved.level,
    taught: once([...saved.taught, ...taught.filter((id) => id.length < 20)]).slice(0, 20),
    favorites,
    recent: without(once([...rules(changes.recent), ...saved.recent]), favorites).slice(0, RECENT),
    won: add(saved.won, changes.won),
    lost: add(saved.lost, changes.lost),
    cosmetics: { ...saved.cosmetics, ...Object.fromEntries(Object.entries(changes.cosmetics ?? {}).filter(([c]) => Object.hasOwn(COSMETICS, c))) },
  }
}
/** Add what a guest had to an account. Where only one can stay, that is the account’s. */
export const join = (saved: Saved, guest: Changes) => change(change(blank(), guest), { ...saved, star: saved.favorites })

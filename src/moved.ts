/**
 * Browsers keep saves per address, so when the game moves, the old address sends them along
 * in the link, and the new one puts them in place before the game reads them. The game used
 * to be Opposition, at michaeldrotar.com/opposition and then at opposition.stayputgames.com.
 * Links go one address at a time, because the older an address is, the older the save it
 * still holds.
 */
import { joined } from './play/keeper'

export interface Move {
  from: string
  /** What a browser keeps once it has taken the saves from there. */
  done: string
  /** Asked when the browser hides where a link came from, because anybody could write one. */
  trust: string
  /** Asked when a guest has other things here. */
  replace: string
}
/** Handled at opposition.stayputgames.com, by `leave.ts`. */
export const FIRST: Move = {
  from: 'https://www.michaeldrotar.com',
  done: 'opposition.moved',
  trust: 'Bring your Opposition save here from michaeldrotar.com?',
  replace: 'You have one Opposition save from michaeldrotar.com and another from opposition.stayputgames.com. Replace the one from opposition.stayputgames.com with the one from michaeldrotar.com?',
}
/** Handled at parallaxduel.stayputgames.com, by `arrive.ts`. */
export const SECOND: Move = {
  from: 'https://opposition.stayputgames.com',
  done: 'opposition.renamed',
  trust: 'Bring your Opposition save here from opposition.stayputgames.com?',
  replace: 'Opposition is now Parallax Duel and has moved here from opposition.stayputgames.com. You have a save from there and another one here. Replace the one here with the one from opposition.stayputgames.com?',
}

const HEAD = '#moved='
const GUEST = 'opposition'
const ACCOUNT = `${GUEST}:`
/** Which account is signed in. */
const WHO = `${GUEST}-player`
const ASKED = `${GUEST}.asked`
/** A guest's things, those of each account, what is set for this device, and count.js's note that somebody doesn't want to be counted. The rest can be loaded again. */
const goes = (key: string) => /^(opposition(:.+|-device)?|uncounted)$/.test(key)

/** The end of a link that takes along what is kept here. `hash` is what the link ended with already. */
export function pack(box: Storage, hash = ''): string {
  const keys = Array.from({ length: box.length }, (_, i) => box.key(i)!).filter(goes)
  if (!keys.length) return hash
  const bytes = new TextEncoder().encode(JSON.stringify(Object.fromEntries(keys.map((k) => [k, box.getItem(k)]))))
  return HEAD + btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) + hash
}

function unpack(text: string): Record<string, string> | null {
  try {
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
    const all = Object.entries(JSON.parse(new TextDecoder().decode(bytes)))
    return Object.fromEntries(all.filter((e): e is [string, string] => goes(e[0]) && typeof e[1] === 'string'))
  } catch {
    return null
  }
}

/** Put what a link brought in place, once. An account's things are the same everywhere, so nobody is asked about those. Returns what the link ended with before the saves were added. */
export function take({ from, done, trust, replace }: Move, hash: string, referrer: string, box: Storage, ask: (question: string) => boolean): string {
  if (!hash.startsWith(HEAD)) return hash
  const [text, ...more] = hash.slice(HEAD.length).split('#')
  // The next address trusts whatever this one sends, so nothing else that looks like saves may go on.
  const rest = more.length && !`#${more[0]}`.startsWith(HEAD) ? `#${more.join('#')}` : ''
  if (box.getItem(done) || !(referrer ? referrer.startsWith(`${from}/`) : ask(trust))) return rest
  const saves = unpack(text)
  if (!saves) return rest
  const mine = saves[GUEST], here = box.getItem(GUEST)
  const over = mine !== undefined && here !== null && here !== mine && ask(replace)
  for (const [key, value] of Object.entries(saves)) {
    const kept = box.getItem(key)
    if (kept !== null && key.startsWith(ACCOUNT)) box.setItem(key, joined(kept, value))
    else if (kept === null || over) box.setItem(key, value)
  }
  // If somebody is signed in here, the game now adds what they had as a guest to their account, as after any sign-in.
  if (mine !== undefined && box.getItem(GUEST) === mine) box.removeItem(WHO)
  box.setItem(done, '1')
  return rest
}

/**
 * Whether to fetch the saves from the old address before the first game here, for a player who
 * didn't come by an old link. Says yes once, and never if it can't remember that it has.
 */
export function detour(hash: string, referrer: string, box: Storage): boolean {
  const back = referrer ? referrer.startsWith(`${SECOND.from}/`) : hash.startsWith(HEAD)
  if (back || [ASKED, SECOND.done, GUEST, WHO].some((k) => box.getItem(k) !== null)) return false
  box.setItem(ASKED, '1')
  return box.getItem(ASKED) === '1'
}

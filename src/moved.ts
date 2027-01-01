/**
 * Browsers keep saves per address, so when the game moves, the old address sends them along
 * in the link, and the new one puts them in place before the game reads them. The game used
 * to be Opposition, at michaeldrotar.com/opposition and then at opposition.stayputgames.com.
 * Links go one address at a time, because the older an address is, the older the save it
 * still holds.
 */
import { blank } from './core/saved'
import { bothOf, DEVICE, deviceOf } from './play/device'
import { combined, given, joined } from './play/keeper'

export interface Move {
  from: string
  /** What a browser keeps once it has taken the saves from there. */
  done: string
  /** Asked when the browser hides where a link came from, because anybody could write one. */
  trust: string
}
/** Handled at opposition.stayputgames.com, by `leave.ts`. */
export const FIRST: Move = {
  from: 'https://www.michaeldrotar.com',
  done: 'opposition.moved',
  trust: 'Bring your Opposition save here from michaeldrotar.com?',
}
/** Handled at parallaxduel.stayputgames.com, by `arrive.ts`. */
export const SECOND: Move = {
  from: 'https://opposition.stayputgames.com',
  done: 'opposition.renamed',
  trust: 'Bring your Opposition save here from opposition.stayputgames.com?',
}

const HEAD = '#moved='
const GUEST = 'opposition'
const ACCOUNT = `${GUEST}:`
/** Which account is signed in. */
const WHO = `${GUEST}-player`
/** The old address has said what it keeps, even if that is nothing. */
const ANSWERED = `${GUEST}.answered`
/** What it said too late for that visit. */
const LATE = `${GUEST}.late`
/** The name that somebody got here while the old address may still know them by another. */
const NAMED = `${GUEST}.named`
/** How long a new player waits for the old address before the game opens without it, in ms. */
const PATIENCE = 2500
/** A guest's things, those of each account, what is set for this device, and count.js's note that somebody doesn't want to be counted. The rest can be loaded again. */
const goes = (key: string) => /^(opposition(:.+|-device|-settings)?|uncounted)$/.test(key)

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

/** Put what a link brought in place, once, together with what is here already. Returns what the link ended with before the saves were added. */
export function take({ from, done, trust }: Move, hash: string, referrer: string, box: Storage, ask: (question: string) => boolean): string {
  if (!hash.startsWith(HEAD)) return hash
  const [text, ...more] = hash.slice(HEAD.length).split('#')
  // The next address trusts whatever this one sends, so nothing else that looks like saves may go on.
  const rest = more.length && !`#${more[0]}`.startsWith(HEAD) ? `#${more.join('#')}` : ''
  if (box.getItem(done) || !(referrer ? referrer.startsWith(`${from}/`) : ask(trust))) return rest
  const saves = unpack(text)
  if (!saves) return rest
  // All of it or nothing, because what is taken twice counts twice. The browser may be full.
  const before = new Map<string, string | null>()
  const put = (key: string, value: string) => {
    if (!before.has(key)) before.set(key, box.getItem(key))
    box.setItem(key, value)
  }
  try {
    put(done, '1')
    // Whoever is signed in here has settings here already.
    if (box.getItem(WHO) === null && Object.keys(saves).length) {
      const save = saves[GUEST] ?? Object.entries(saves).find(([key]) => key.startsWith(ACCOUNT))?.[1]
      const there = deviceOf({ getItem: (key) => (key === GUEST ? save : saves[key]) ?? null })
      put(DEVICE, JSON.stringify(bothOf(deviceOf(box), there)))
    }
    for (const [key, value] of Object.entries(saves)) {
      if (key === DEVICE) continue
      const kept = box.getItem(key)
      const own = ACCOUNT + box.getItem(WHO)
      const account = box.getItem(own)
      // What somebody had as a guest goes to the account that is signed in here, as after any sign-in.
      if (key === GUEST && account !== null) put(own, given(account, value))
      else if (kept === null) put(key, value)
      else if (key.startsWith(ACCOUNT)) put(key, joined(kept, value))
      else if (key === GUEST && kept !== value) put(key, combined(kept, value, box.getItem(NAMED)))
    }
  } catch (e) {
    for (const key of before.keys()) box.removeItem(key)
    for (const [key, value] of before) if (value !== null) box.setItem(key, value)
    throw e
  }
  return rest
}

/**
 * Fetch the saves from the old address before the game reads what is here, for players who didn't come by an old link.
 * `ask` gets what `pack` makes of them there, or `null` if that can't be reached. Until there has been an answer,
 * every visit asks again. Only somebody who may be new waits for it. What comes later than that is taken in on the
 * next visit, because by then the game is playing with what is here.
 */
export async function collect(box: Storage, online: boolean, ask: () => Promise<string | null>) {
  const has = (key: string) => box.getItem(key) !== null
  if (has(SECOND.done) || has(ANSWERED)) return
  const bring = (text: string) => {
    take(SECOND, text, `${SECOND.from}/`, box, () => false)
    box.setItem(ANSWERED, '1')
    box.removeItem(LATE)
    box.removeItem(NAMED)
  }
  const late = box.getItem(LATE)
  if (online && late !== null) return bring(late)
  const fresh = !has(GUEST) && !has(WHO)
  let open = false
  if (online) {
    const answer = ask().then((text) => {
      if (text !== null) open ? box.setItem(LATE, text) : bring(text)
    }).catch(() => { /* The browser is full, so a later visit asks again. */ })
    if (fresh || has(NAMED)) await Promise.race([answer, new Promise((done) => setTimeout(done, PATIENCE))])
  }
  open = true
  if (!fresh || has(GUEST) || has(ANSWERED)) return
  const usual = blank()
  box.setItem(NAMED, usual.name)
  box.setItem(GUEST, JSON.stringify(usual))
}

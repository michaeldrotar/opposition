import { signAs } from './lobby'
import { ACCOUNT_PAGE, reach } from './studio'
import { waitAfter } from './waits'

/** The part of the studio's shared script that knows who is signed in: https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account */
interface Shared {
  available: boolean
  maySignedIn: () => boolean
  followUser: (on: (user: string | null) => void) => Promise<void>
  signIn: () => Promise<void>
  freshPass: () => Promise<string | null>
}

/** `wait`: somebody was signed in the last time, and probably still is. */
export let account: 'out' | 'wait' | 'in' = 'out'
let shared: Promise<Shared> | undefined
let following: Promise<void> | undefined
let on = () => {}
function set(to: typeof account) {
  account = to
  on()
}
const SCRIPT = `${ACCOUNT_PAGE}/session.js`
const load = () => (shared ??= reach(SCRIPT).then(() => import(/* @vite-ignore */ SCRIPT)).catch((e) => {
  shared = undefined
  throw e
}))
let tell = (_: string | null) => {}
/** Who is signed in, once that is known. */
let user: string | null | undefined
const follow = (it: Shared) => (following ??= it.followUser((now) => {
  user = now
  tell(user)
  if (user) prove(it)
  else set('out')
}).catch((e) => {
  following = undefined
  throw e
}))

/** How often in a row the database hasn't heard who is signed in. */
let failed = 0
let timer: ReturnType<typeof setTimeout> | undefined
let trying = false
/** Tell the database who is signed in. */
const prove = ({ freshPass }: Shared) => signAs(() => pass(freshPass), (ok) => {
  set(ok ? 'in' : 'out')
  if (ok) failed = 0
  else later()
})
/** If this throws, which it does while sign-in can't be reached, the database's client never connects again. */
const pass = async (freshPass: Shared['freshPass']) => {
  try { return await freshPass() ?? null } catch { return null }
}
function later() {
  clearTimeout(timer)
  timer = setTimeout(() => void connect(), waitAfter(failed++))
}
/** Find out who is signed in and tell the database, unless it knows. Whatever fails is tried again later. */
async function connect() {
  if (trying || account === 'in' || user === null) return
  trying = true
  clearTimeout(timer)
  try {
    const it = await load()
    if (!it.available) return
    if (!following && !it.maySignedIn()) {
      user = null
      set('out')
      tell(null)
    } else if (!user) {
      if (!failed) set('wait')
      await follow(it)
    }
    // The client holds everything back while it waits for a pass, so it only hears of one that is there.
    else if (await pass(it.freshPass)) prove(it)
    else later()
  } catch {
    set('out')
    later()
  } finally {
    trying = false
  }
}
/** The connection or the page is back, so there is no reason to wait any longer. */
function back() {
  if (document.hidden) return
  failed = 0
  void connect()
}

/** Find out whether somebody is signed in, now and on every change. Guests load nothing from Clerk. `who` hears their ID, or `null` for nobody, but nothing as long as that can’t be found out. */
export async function followAccount(change: () => void, who: (user: string | null) => void = () => {}) {
  on = change
  tell = who
  addEventListener('online', back)
  addEventListener('pageshow', back)
  document.addEventListener('visibilitychange', back)
  await connect()
}

/** Open the sign-in, where one can also make an account. It may load the page again. Fails if it can't be reached. */
export async function signIn() {
  const it = await load()
  if (!it.available) throw new Error('No accounts here')
  await follow(it)
  if (account === 'out') await it.signIn()
}

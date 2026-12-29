import { signAs } from './lobby'

/** The part of the studio's shared script that knows who is signed in: https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account */
interface Shared {
  available: boolean
  maySignedIn: () => boolean
  followUser: (on: (user: string | null) => void) => Promise<void>
  signIn: () => Promise<void>
  freshPass: () => Promise<string | null>
}
export const ACCOUNT_PAGE: string = import.meta.env.VITE_ACCOUNT ?? 'https://www.stayputgames.com/account'

/** Developer features are only for admins and for local copies. To anyone else they mean nothing: https://github.com/michaeldrotar/stay-put-games#admin-pages */
export async function mayDevelop(): Promise<boolean> {
  if (import.meta.env.DEV || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return true
  return import(/* @vite-ignore */ new URL('admin/is-admin.js', ACCOUNT_PAGE).href).then((it) => it.isAdmin()).catch(() => false)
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
const load = () => (shared ??= import(/* @vite-ignore */ `${ACCOUNT_PAGE}/session.js`).catch((e) => {
  shared = undefined
  throw e
}))
/** Whether somebody has been signed in since this session of the browser began, which it keeps for the next page. */
const BEEN = 'opposition-signed-in'
let left = () => {}
function been(is: boolean) {
  try {
    if (is) sessionStorage.setItem(BEEN, '1')
    else if (sessionStorage.getItem(BEEN)) {
      sessionStorage.removeItem(BEEN)
      left()
    }
  } catch { /* A private window forgets. */ }
}
const follow = ({ followUser, freshPass }: Shared) => (following ??= followUser((user) => {
  been(!!user)
  if (user) signAs(freshPass, (ok) => set(ok ? 'in' : 'out'))
  else set('out')
}).catch((e) => {
  following = undefined
  throw e
}))

/** Find out whether somebody is signed in, now and on every change. Guests load nothing from Clerk. `signedOut`: whoever was signed in during this session no longer is, which may have happened on another page. */
export async function followAccount(change: () => void, signedOut = () => {}) {
  on = change
  left = signedOut
  try {
    const it = await load()
    if (!it.available) return
    if (!it.maySignedIn()) return been(false)
    set('wait')
    await follow(it)
  } catch {
    set('out')
  }
}

/** Open the sign-in, where one can also make an account. It may load the page again. Fails if it can't be reached. */
export async function signIn() {
  const it = await load()
  if (!it.available) throw new Error('No accounts here')
  await follow(it)
  if (account === 'out') await it.signIn()
}

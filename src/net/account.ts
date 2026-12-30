import { signAs } from './lobby'
import { ACCOUNT_PAGE } from './studio'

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
const load = () => (shared ??= import(/* @vite-ignore */ `${ACCOUNT_PAGE}/session.js`).catch((e) => {
  shared = undefined
  throw e
}))
let tell = (_: string | null) => {}
const follow = ({ followUser, freshPass }: Shared) => (following ??= followUser((user) => {
  tell(user)
  if (user) signAs(freshPass, (ok) => set(ok ? 'in' : 'out'))
  else set('out')
}).catch((e) => {
  following = undefined
  throw e
}))

/** Find out whether somebody is signed in, now and on every change. Guests load nothing from Clerk. `who` hears their ID, or `null` for nobody, but nothing as long as that can’t be found out. */
export async function followAccount(change: () => void, who: (user: string | null) => void = () => {}) {
  on = change
  tell = who
  try {
    const it = await load()
    if (!it.available) return
    if (!it.maySignedIn()) return who(null)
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

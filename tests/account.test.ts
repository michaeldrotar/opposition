import { beforeEach, expect, it, vi } from 'vitest'

/** Stands in for the shared script of the studio. */
const shared = { signedIn: false, tell: (_: string | null) => {} }
const script = `export const available = true
export const maySignedIn = () => globalThis.shared.signedIn
export const followUser = async (on) => { globalThis.shared.tell = on; on('me') }
export const freshPass = async () => 'pass' //`

/** What the browser keeps from page to page. */
let session: Map<string, string>
/** Open a page, and say how often it hears that its player has signed out. */
async function open(signedIn: boolean) {
  vi.resetModules()
  shared.signedIn = signedIn
  const { followAccount } = await import('../src/net/account')
  const signedOut = vi.fn()
  await followAccount(() => {}, signedOut)
  return signedOut
}
beforeEach(() => {
  session = new Map()
  vi.stubEnv('VITE_ACCOUNT', `data:text/javascript,${encodeURIComponent(script)}`)
  vi.stubGlobal('shared', shared)
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => session.get(key) ?? null, setItem: (key: string, value: string) => session.set(key, value), removeItem: (key: string) => session.delete(key) })
})

it('tells that a player signs out while the page is open', async () => {
  const signedOut = await open(true)
  expect(signedOut).not.toHaveBeenCalled()
  shared.tell(null)
  expect(signedOut).toHaveBeenCalledOnce()
})
it('tells it once when that happened on another page', async () => {
  await open(true)
  expect(await open(false)).toHaveBeenCalledOnce()
  expect(await open(false)).not.toHaveBeenCalled()
})
it('has nothing to tell a guest', async () => {
  expect(await open(false)).not.toHaveBeenCalled()
})

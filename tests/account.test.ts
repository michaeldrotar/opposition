import { beforeEach, expect, it, vi } from 'vitest'

/** Stands in for the shared script of the studio. */
const shared = { signedIn: false, tell: (_: string | null) => {} }
const script = `export const available = true
export const maySignedIn = () => globalThis.shared.signedIn
export const followUser = async (on) => { globalThis.shared.tell = on; on('me') }
export const freshPass = async () => 'pass' //`

/** Open a page, and say who it hears is signed in. */
async function open(signedIn: boolean) {
  vi.resetModules()
  shared.signedIn = signedIn
  const { followAccount } = await import('../src/net/account')
  const who = vi.fn()
  await followAccount(() => {}, who)
  return who
}
beforeEach(() => {
  vi.stubEnv('VITE_ACCOUNT', `data:text/javascript,${encodeURIComponent(script)}`)
  vi.stubGlobal('shared', shared)
})

it('tells who is signed in, and when they sign out', async () => {
  const who = await open(true)
  expect(who.mock.calls).toEqual([['me']])
  shared.tell(null)
  expect(who).toHaveBeenLastCalledWith(null)
})
it('tells that nobody is signed in, without asking Clerk', async () => {
  shared.tell = () => { throw new Error('Asked') }
  expect((await open(false)).mock.calls).toEqual([[null]])
})
it('tells nothing if that can’t be found out', async () => {
  vi.stubEnv('VITE_ACCOUNT', 'data:text/javascript,throw 1//')
  expect(await open(true)).not.toHaveBeenCalled()
})

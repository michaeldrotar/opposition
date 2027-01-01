import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** Stands in for the shared script of the studio. `online`: whether it can get a pass. */
const shared = { signedIn: false, online: true, tell: (_: string | null) => {} }
const script = `export const available = true
export const maySignedIn = () => globalThis.shared.signedIn
export const followUser = async (on) => { if (!globalThis.shared.online) throw new Error('Offline'); globalThis.shared.tell = on; on('me') }
export const freshPass = async () => { if (!globalThis.shared.online) throw new Error('Offline'); return 'pass' } //`
/** Stands in for the database's client, which asks for a pass at once and gives up for good without one. */
const client = { fail: async () => {} }
vi.mock('../src/net/lobby', () => ({
  signAs: (token: () => Promise<string | null>, on: (ok: boolean) => void) => {
    client.fail = async () => { on(!!(await token())) }
    void client.fail()
  },
}))

const page = Object.assign(new EventTarget(), { hidden: false })
/** Open a page, and say who it hears is signed in and whether the database knows. `known`: somebody was signed in the last time. */
async function open(signedIn: boolean, known = false) {
  vi.resetModules()
  shared.signedIn = signedIn
  const it = await import('../src/net/account')
  const who = vi.fn()
  await it.followAccount(() => {}, who, known)
  await vi.advanceTimersByTimeAsync(0)
  return { who, look: it.lookAgain, get account() { return it.account } }
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  shared.online = true
  vi.stubEnv('VITE_ACCOUNT', `data:text/javascript,${encodeURIComponent(script)}`)
  vi.stubGlobal('shared', shared)
  vi.stubGlobal('document', page)
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
})
afterEach(() => { vi.useRealTimers() })

it('tells who is signed in, and when they sign out', async () => {
  const { who } = await open(true)
  expect(who.mock.calls).toEqual([['me']])
  shared.tell(null)
  expect(who).toHaveBeenLastCalledWith(null)
})
it('tells that nobody is signed in, without asking Clerk', async () => {
  shared.tell = () => { throw new Error('Asked') }
  expect((await open(false)).who.mock.calls).toEqual([[null]])
})
it('tells nothing as long as that can’t be found out', async () => {
  shared.online = false
  const page = await open(true)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(page.who).not.toHaveBeenCalled()
  expect(page.account).toBe('away')
  shared.online = true
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  expect(page.who.mock.calls).toEqual([['me']])
  expect(page.account).toBe('in')
})
it('signs in to the database again after it lost the connection, by itself or as soon as the browser is online or the page is back', async () => {
  const it = await open(true)
  expect(it.account).toBe('in')
  const lose = async () => {
    shared.online = false
    await client.fail()
    // Long enough for the next try to be minutes away.
    await vi.advanceTimersByTimeAsync(15 * 60_000)
    expect(it.account).toBe('away')
    shared.online = true
  }
  await lose()
  await vi.advanceTimersByTimeAsync(5 * 60_000)
  expect(it.account).toBe('in')
  for (const event of ['online', 'visibilitychange', 'pageshow']) {
    await lose()
    page.dispatchEvent(new Event(event))
    await vi.advanceTimersByTimeAsync(0)
    expect(it.account).toBe('in')
  }
  expect(it.who.mock.calls).toEqual([['me']])
})
it('takes whoever was signed in for that as long as not even the script can be reached', async () => {
  vi.stubEnv('VITE_ACCOUNT', 'data:text/javascript,throw 1 //')
  for (const known of [true, false]) {
    const page = await open(false, known)
    expect(page.account).toBe(known ? 'away' : 'out')
    expect(page.who).not.toHaveBeenCalled()
  }
})
it('takes them for signed in, but away, while finding out takes long', async () => {
  vi.stubEnv('VITE_ACCOUNT', `data:text/javascript,${encodeURIComponent('export const available = true; export const maySignedIn = () => true; export const followUser = (on) => new Promise((done) => { globalThis.shared.answer = () => { on("me"); done() } }); export const freshPass = async () => "pass" //')}`)
  vi.resetModules()
  const it = await import('../src/net/account')
  void it.followAccount(() => {}, () => {}, true)
  await vi.waitFor(() => expect(shared).toHaveProperty('answer'))
  expect(it.account).toBe('wait')
  await vi.advanceTimersByTimeAsync(15_000)
  expect(it.account).toBe('away')
  ;(shared as unknown as { answer: () => void }).answer()
  await vi.advanceTimersByTimeAsync(0)
  expect(it.account).toBe('in')
})
it('signs in when that has happened on another page', async () => {
  const page = await open(false)
  shared.signedIn = true
  page.look()
  await vi.waitFor(() => expect(page.account).toBe('in'))
  expect(page.who).toHaveBeenLastCalledWith('me')
})
it('stops trying once they have signed out', async () => {
  const it = await open(true)
  shared.online = false
  await client.fail()
  shared.tell(null)
  shared.online = true
  await vi.advanceTimersByTimeAsync(60 * 60_000)
  expect(it.account).toBe('out')
})
it('loads no script before everything that it imports can be reached', async () => {
  const files: Record<string, string> = { 'https://x.test/a/one.js': "import { two } from './two.js'\nexport { three } from '../three.js'", 'https://x.test/a/two.js': "import { one } from './one.js'", 'https://x.test/three.js': '' }
  const broken = new Set<string>()
  vi.stubGlobal('fetch', async (url: string) => {
    if (broken.has(url)) throw new TypeError('Failed to fetch')
    return new Response(files[url], { status: url in files ? 200 : 404 })
  })
  const { reach } = await import('../src/net/studio')
  await reach('https://x.test/a/one.js')
  for (const url of Object.keys(files)) {
    broken.add(url)
    await expect(reach('https://x.test/a/one.js')).rejects.toThrow()
    broken.delete(url)
  }
  await expect(reach('https://x.test/gone.js')).rejects.toThrow()
  vi.unstubAllGlobals()
})

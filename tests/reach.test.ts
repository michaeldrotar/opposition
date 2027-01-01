import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** Stands in for the database’s client, which waits for a connection with whatever it is asked. */
const client = { tell: (_: { isWebSocketConnected: boolean; connectionRetries: number }) => {}, answer: (_: unknown) => {}, send: (_: unknown) => {} }
vi.mock('convex/browser', () => ({
  ConvexClient: class {
    subscribeToConnectionState(on: typeof client.tell) { client.tell = on; return () => {} }
    onUpdate(_: unknown, __: unknown, on: typeof client.send) { client.send = on; return () => {} }
    query() { return new Promise((done) => { client.answer = done }) }
  },
  ConvexHttpClient: class {},
}))
const up = () => client.tell({ isWebSocketConnected: true, connectionRetries: 0 })
const down = () => client.tell({ isWebSocketConnected: false, connectionRetries: 1 })

const page = Object.assign(new EventTarget(), { onLine: true })
/** Whether the website answers. */
let site = true
const settle = () => vi.advanceTimersByTimeAsync(0)
const lose = () => { site = false; page.dispatchEvent(new Event('offline')); return settle() }
const find = () => { site = true; page.dispatchEvent(new Event('online')); return settle() }
let lobby: typeof import('../src/net/lobby')
let changed: ReturnType<typeof vi.fn>
beforeEach(async () => {
  vi.useFakeTimers()
  site = true
  vi.stubGlobal('navigator', page)
  vi.stubGlobal('fetch', async (path: string, { method }: RequestInit) => {
    if (!site || path !== '/' || method !== 'HEAD') throw new TypeError('Failed to fetch')
    return new Response()
  })
  vi.stubGlobal('dispatchEvent', page.dispatchEvent.bind(page))
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
  vi.stubEnv('VITE_CONVEX_URL', 'http://127.0.0.1:1')
  vi.resetModules()
  lobby = await import('../src/net/lobby')
  lobby.followReach((changed = vi.fn(() => lobby.reached)))
  up()
  await settle()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })
const said = () => changed.mock.results.map(({ value }) => value)

it('says at once that the browser has gone offline, and is back only with the database', async () => {
  await lose()
  expect(said()).toEqual([false])
  down()
  vi.advanceTimersByTime(5000)
  await find()
  expect(said()).toEqual([false])
  up()
  expect(said()).toEqual([false, true])
})
it('goes by whether the website answers, when the browser says it’s online without internet', async () => {
  vi.resetModules()
  site = false
  lobby = await import('../src/net/lobby')
  lobby.followReach((changed = vi.fn(() => lobby.reached)))
  await settle()
  expect(said()).toEqual([false])
  expect(await lobby.check()).toBe(false)
  // Whoever waits for a connection hears it as soon as the website answers again.
  const back = vi.fn()
  page.addEventListener('online', back)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(back).not.toHaveBeenCalled()
  site = true
  await vi.advanceTimersByTimeAsync(30_000)
  expect(back).toHaveBeenCalledOnce()
  up()
  expect(said()).toEqual([false, true])
})
it('says that the connection is back also when the database notices first', async () => {
  await lose()
  down()
  const back = vi.fn()
  page.addEventListener('online', back)
  up()
  expect(said()).toEqual([false, true])
  expect(back).toHaveBeenCalledOnce()
})
it('goes on with a connection that outlived a moment offline', async () => {
  await lose()
  await find()
  expect(said()).toEqual([false, true])
})
it('says nothing about a break of a moment', () => {
  down()
  vi.advanceTimersByTime(1000)
  up()
  vi.advanceTimersByTime(5000)
  expect(said()).toEqual([])
  down()
  vi.advanceTimersByTime(5000)
  expect(said()).toEqual([false])
})
it('gives up looking for a game once the connection is lost, whatever the answer is later', async () => {
  const found = expect(lobby.findGame('ABCDE')).rejects.toThrow()
  await lose()
  client.answer({ open: true })
  await found
})
it('has no open games without a connection, and the same ones after it', async () => {
  const on = vi.fn()
  lobby.followGames(on)
  client.send(['game'])
  await lose()
  await find()
  expect(on.mock.calls).toEqual([[['game']], [null], [['game']]])
})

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
let lobby: typeof import('../src/net/lobby')
let changed: ReturnType<typeof vi.fn>
beforeEach(async () => {
  vi.useFakeTimers()
  page.onLine = true
  vi.stubGlobal('navigator', page)
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
  vi.stubEnv('VITE_CONVEX_URL', 'http://127.0.0.1:1')
  vi.resetModules()
  lobby = await import('../src/net/lobby')
  lobby.followReach((changed = vi.fn(() => lobby.reached)))
  up()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })
const said = () => changed.mock.results.map(({ value }) => value)

it('says at once that the browser has gone offline, and is back only with the database', () => {
  page.onLine = false
  page.dispatchEvent(new Event('offline'))
  expect(said()).toEqual([false])
  down()
  vi.advanceTimersByTime(5000)
  page.onLine = true
  page.dispatchEvent(new Event('online'))
  expect(said()).toEqual([false])
  up()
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
  const found = lobby.findGame('ABCDE')
  page.onLine = false
  page.dispatchEvent(new Event('offline'))
  client.answer({ open: true })
  await expect(found).rejects.toThrow()
})
it('has no open games without a connection, and the same ones after it', () => {
  const on = vi.fn()
  lobby.followGames(on)
  client.send(['game'])
  page.onLine = false
  page.dispatchEvent(new Event('offline'))
  page.onLine = true
  page.dispatchEvent(new Event('online'))
  expect(on.mock.calls).toEqual([[['game']], [null], [['game']]])
})

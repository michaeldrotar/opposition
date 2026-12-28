import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connectRelay } from '../src/net/relay'

/** Two servers that know nothing of each other. The website sends each new connection to the next in `route`. */
let route: number[]
let servers: Map<string, Socket>[]
class Socket {
  static OPEN = 1
  readyState = 0
  bufferedAmount = 0
  onopen = () => {}
  onclose = () => {}
  onmessage = (_: { data: string }) => {}
  private who = ''
  private server = servers[route.shift() ?? 0]
  constructor() {
    setTimeout(() => { this.readyState = 1; this.onopen() }, 10)
  }
  send(data: string) {
    const { token, to, packet } = JSON.parse(data)
    if (token) {
      this.who = token
      this.server.get(token)?.close()
      this.server.set(token, this)
      this.tell({ ready: true })
    } else this.server.get(to)?.tell({ from: this.who, packet })
  }
  tell(message: object) { setTimeout(() => this.onmessage({ data: JSON.stringify(message) }), 10) }
  close() {
    if (this.server.get(this.who) === this) this.server.delete(this.who)
    this.readyState = 3
    setTimeout(() => this.onclose(), 10)
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  servers = [new Map(), new Map()]
  vi.stubGlobal('WebSocket', Socket)
  vi.stubGlobal('window', { location: { href: 'http://localhost/' }, setTimeout, clearTimeout, setInterval, clearInterval })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Both talk all the time. Returns the longest that either heard nothing, after `settled` milliseconds. */
async function talk(ms: number, settled: number) {
  const heard = { a: 0, b: 0 }
  let longest = 0
  const a = connectRelay('a', () => { heard.a = Date.now() })
  const b = connectRelay('b', () => { heard.b = Date.now() })
  const start = Date.now()
  for (let t = 0; t < ms; t += 50) {
    a.send(JSON.stringify({ to: 'b', packet: 1 }))
    b.send(JSON.stringify({ to: 'a', packet: 1 }))
    await vi.advanceTimersByTimeAsync(50)
    if (Date.now() - start > settled) longest = Math.max(longest, Date.now() - Math.min(heard.a, heard.b))
  }
  a.close()
  b.close()
  return longest
}

it('keeps two players in touch, also when it renews their connections', async () => {
  route = []
  expect(await talk(600_000, 200)).toBeLessThan(1000)
})

it('brings together two players who landed on different servers', async () => {
  route = [0, 1, 1, 0, 1, 1]
  expect(await talk(30_000, 10_000)).toBeLessThan(1000)
})

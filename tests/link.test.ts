import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { POST } from '../api/games'
import { Link, openGames } from '../src/net/link'

/** Two browsers on one network. While `cut`, nothing gets from one to the other. */
let cut = false
let asked = 0
let offered: FakeRtc
class FakeChannel {
  readyState = 'connecting'
  bufferedAmount = 0
  other!: FakeChannel
  onmessage = (_: { data: string }) => {}
  send(data: string) { if (!cut) setTimeout(() => this.other.onmessage({ data }), 20) }
}
class FakeRtc {
  iceGatheringState = 'complete'
  signalingState = 'stable'
  connectionState = 'connected'
  localDescription = { sdp: 'v=0 a=candidate' }
  channel = new FakeChannel()
  ondatachannel = (_: { channel: FakeChannel }) => {}
  createDataChannel() { offered = this; return this.channel }
  async createOffer() { this.signalingState = 'have-local-offer' }
  async createAnswer() {}
  async setLocalDescription() {}
  async setRemoteDescription({ type }: { type: string }) {
    if (type === 'offer') return this.ondatachannel({ channel: this.channel })
    this.signalingState = 'stable'
    const [a, b] = [this.channel, answering.channel]
    a.other = b
    b.other = a
    a.readyState = b.readyState = 'open'
  }
  async getStats() { return new Map() }
  close() {}
  constructor() { if (offered) answering = this }
}
let answering: FakeRtc

beforeEach(() => {
  vi.useFakeTimers()
  cut = false
  asked = 0
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('removeEventListener', () => {})
  vi.stubGlobal('window', { location: { href: 'http://localhost/' }, setTimeout, clearTimeout })
  vi.stubGlobal('WebSocket', class { static OPEN = 1; close() {} })
  vi.stubGlobal('RTCPeerConnection', FakeRtc)
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url !== '/api/games') return Response.json({ iceServers: [] })
    asked++
    return POST(new Request('http://localhost/api/games', { method: 'POST', body: init.body }))
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('rarely asks the website during a match, but at once when the other player goes quiet', async () => {
  const on = { change() {}, packet() {}, end() {} }
  const links = [new Link('Blue Hippopotamus', on)]
  const wait = async (ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      for (const link of links) link.beat()
      await vi.advanceTimersByTimeAsync(20)
    }
  }
  await wait(100)
  const [game] = await openGames()
  links.push(new Link('Red Otter', on, game.id))
  await wait(8000)
  expect(links.map((l) => l.open)).toEqual([true, true])

  asked = 0
  await wait(180_000)
  expect(asked).toBeLessThanOrEqual(20)
  expect(await openGames()).toEqual([])

  cut = true
  await wait(8000)
  expect(links.map((l) => l.path)).toEqual(['Via server', 'Via server'])
})

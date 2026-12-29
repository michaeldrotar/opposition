import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ARRIVAL, Duel } from '../src/net/duel'
import { Link } from '../src/net/link'
import { followGames } from '../src/net/lobby'
import type { OpenGame } from '../src/net/room'
import { Session, type Ending } from '../src/net/session'
import { database } from './convex'

let db: ReturnType<typeof database>
/** How often the database has been asked for something, or has told somebody something new. */
let asked = 0
/** Convex's client, on a database in memory. It hears of a change within a tenth of a second. */
vi.mock('convex/browser', () => {
  type Call = Parameters<typeof db.query>
  class Client {
    mutation(...[what, args]: Parameters<typeof db.mutation>) {
      asked++
      return db.mutation(what, args)
    }
    onUpdate(what: Call[0], args: Call[1], on: (news: unknown) => void) {
      let last = ''
      const look = async () => {
        const news = await db.query(what, args)
        if (JSON.stringify(news) === last) return
        last = JSON.stringify(news)
        asked++
        on(news)
      }
      const timer = setInterval(look, 100)
      let stopped = false
      return () => {
        if (stopped) throw new Error('Already stopped')
        stopped = true
        clearInterval(timer)
      }
    }
    subscribeToConnectionState() { return () => {} }
  }
  return { ConvexClient: Client, ConvexHttpClient: Client }
})

/** Two browsers on one network. While `cut`, nothing gets from one to the other. */
let cut = false
let offered: FakeRtc | undefined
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
  offered = undefined
  db = database()
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('removeEventListener', () => {})
  vi.stubGlobal('window', { location: { href: 'http://localhost/' }, setTimeout, clearTimeout, setInterval, clearInterval })
  vi.stubGlobal('WebSocket', class { static OPEN = 1; close() {} })
  vi.stubGlobal('RTCPeerConnection', FakeRtc)
  vi.stubGlobal('fetch', async () => Response.json({ iceServers: [] }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('brings two players together, rarely asks the website during a match, and tries the relay when the other player goes quiet', async () => {
  const on = { change() {}, packet() {}, end() {} }
  const links = [new Link('Blue Hippopotamus', on, 'host')]
  const wait = async (ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      for (const link of links) link.beat()
      await vi.advanceTimersByTimeAsync(20)
    }
  }
  let games: OpenGame[] | null = null
  followGames((found) => { games = found })
  // The database in memory takes real time to start.
  await vi.waitUntil(async () => { await wait(20); return games?.length }, 10_000)
  links.push(new Link('Red Otter', on, { join: games![0].id }))
  await wait(8000)
  expect(links.map((l) => l.open)).toEqual([true, true])

  asked = 0
  await wait(180_000)
  expect(asked).toBeLessThanOrEqual(20)
  expect(games).toEqual([])

  cut = true
  await wait(8000)
  expect(links.map((l) => l.path)).toEqual(['Via server', 'Via server'])
})

it('tells both players that their versions differ, whoever notices first', async () => {
  const ends: Ending[] = []
  const sessions: Session[] = []
  const play = (name: string, way: ConstructorParameters<typeof Session>[1], begin = () => {}) => {
    const session = new Session(name, way, { change() {}, begin, end: (why) => { ends.push(why); sessions.splice(sessions.indexOf(session), 1) } })
    sessions.push(session)
  }
  const wait = async (ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      for (const s of [...sessions]) {
        s.beat()
        s.duel?.step({ to: 0, burst: false })
      }
      await vi.advanceTimersByTimeAsync(20)
    }
  }
  play('Blue Hippopotamus', 'host')
  let games: OpenGame[] | null = null
  followGames((found) => { games = found })
  await vi.waitUntil(async () => { await wait(20); return games?.length }, 10_000)
  // The guest's page plays by other rules.
  play('Red Otter', { join: games![0].id }, () => { sessions[1].duel = new Duel(1, true, 7, ARRIVAL, 'guide:off') })
  await wait(20_000)
  expect(ends).toEqual(['split', 'split'])
})

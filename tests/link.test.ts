import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Link } from '../src/net/link'
import { Session, type Ending } from '../src/net/session'
import { followGames } from '../src/net/lobby'
import type { OpenGame } from '../src/net/room'
import { database } from './convex'

let db: ReturnType<typeof database>
/** How often the database has been asked for something, or has told somebody something new. */
let asked = 0
/** News that never gets to a browser, by the token of the player there. */
let withheld = (_: string, _news: any) => false
/** Convex's client, on a database in memory. It hears of a change within a tenth of a second. */
vi.mock('convex/browser', () => {
  type Call = Parameters<typeof db.query>
  class Client {
    mutation(...[what, args]: Parameters<typeof db.mutation>) {
      asked++
      return db.withIdentity({ subject: String(args.name) }).mutation(what, args)
    }
    onUpdate(what: Call[0], args: Call[1], on: (news: unknown) => void) {
      let last = ''
      const look = async () => {
        const news = await db.query(what, args)
        if (JSON.stringify(news) === last || withheld(args.token as string, news)) return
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
/** What becomes of a packet on its way. */
let mangle = (data: string, _byGuest: boolean) => data
class FakeChannel {
  readyState = 'connecting'
  bufferedAmount = 0
  other!: FakeChannel
  onmessage = (_: { data: string }) => {}
  send(data: string) { if (!cut) setTimeout(() => this.other.onmessage({ data: mangle(data, this === offered?.channel) }), 20) }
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
  mangle = (data) => data
  withheld = () => false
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

const wait = async (ms: number, beat: () => void) => {
  for (let t = 0; t < ms; t += 20) {
    beat()
    await vi.advanceTimersByTimeAsync(20)
    // Signatures and the database take real time.
    await new Promise(yieldNow)
  }
}
const yieldNow = setImmediate
/** Two players look for a ranked match, the second once the first is waiting and so is the host. */
async function search() {
  const ends: Ending[][] = [[], []]
  const sessions: Session[] = []
  const run = (ms: number) => wait(ms, () => {
    for (const session of sessions) {
      session.beat()
      session.duel?.step({ to: 0, boost: false })
    }
  })
  for (const [i, name] of ['Red Otter', 'Blue Hippopotamus'].entries()) {
    const session = new Session(name, 'rank', { change() {}, begin() {}, end: (why) => ends[i].push(why) })
    sessions.push(session)
    // Making the keys takes real time, and never the same.
    await vi.waitUntil(async () => { await run(20); return session.link.room }, 10_000)
  }
  return { ends, sessions, run }
}
const players = () => db.run(async (ctx) => (await ctx.db.query('players').collect()).map(({ name, won, lost }) => ({ name, won, lost })))

for (const [what, is] of [
  ['that there is a match', (news: any) => !!news?.ranked?.match],
  ['how the match begins', (news: any) => news?.seed !== undefined],
] as const)
  it(`counts a match for nobody if one browser never hears ${what}`, async () => {
    const { ends, sessions, run } = await search()
    withheld = (token, news) => token === sessions[1].link.seat.pass && is(news)
    await run(60_000)
    expect(sessions.map((s) => !!s.duel)).toEqual([true, false])
    expect(await players()).toEqual([])
    expect(ends).toEqual([['unstarted'], ['unstarted']])
  })

it('starts a slow match late, and then counts it against whoever leaves', async () => {
  const { ends, sessions, run } = await search()
  withheld = (token, news) => token === sessions[1].link.seat.pass && news?.seed !== undefined
  await run(12_000)
  withheld = () => false
  await run(10_000)
  expect(ends).toEqual([[], []])
  sessions[1].leave()
  await run(20_000)
  expect(ends).toEqual([['left'], []])
  expect(await players()).toEqual([{ name: 'Red Otter', won: 1, lost: 0 }, { name: 'Blue Hippopotamus', won: 0, lost: 1 }])
})

it('stops a match soon if the other player never signs it', async () => {
  const { ends, sessions, run } = await search()
  mangle = (data, byGuest) => (byGuest ? JSON.stringify({ ...JSON.parse(data), seal: null }) : data)
  await run(60_000)
  expect(sessions[0].duel!.sure.tick).toBeLessThan(240)
  expect(ends[0]).toEqual(['unstarted'])
})

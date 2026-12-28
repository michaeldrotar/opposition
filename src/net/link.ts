import { connectRelay } from './relay'
import { isName } from './names'
import type { OpenGame, Room, RoomResponse } from './room'

export type Path = 'Direct' | 'Relayed' | 'Via server'
/** `gone`: that game is no longer there. `full`: somebody else joined first. `busy`: too many open games. `left`: the other player left. `lost`: the connection broke. `failed`: none could be made. */
export type End = 'gone' | 'full' | 'busy' | 'left' | 'lost' | 'failed'
export interface Listener {
  /** Somebody came or went, or the connection opened. */
  change: () => void
  packet: (p: Record<string, unknown>) => void
  end: (why: End) => void
}

const ENDPOINT = '/api/games'
/** Try the server if the browsers have not reached each other by then. */
const RTC_PATIENCE = 14_000
const RELAY_PATIENCE = 22_000
/** No word for this long means trouble: ask the website what is going on. */
const HUSH = 3000
/** How often to ask while the players hear each other. Both keep their places if one request fails. */
const CALM = { direct: 18_000, relay: 9000 }
/** No word for this long ends a match. */
const SILENCE = 12_000

const post = (body: object, init: RequestInit = {}) =>
  fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal: init.keepalive ? undefined : AbortSignal.timeout(7000), ...init })

/** Who is waiting for somebody to join. Throws if the website cannot be reached. */
export async function openGames(): Promise<OpenGame[]> {
  const res = await post({ action: 'list' })
  if (!res.ok) throw new Error('unavailable')
  const { games } = (await res.json()) as { games: OpenGame[] }
  return games.filter((g) => isName(g.name)).sort((a, b) => (a.id < b.id ? -1 : 1))
}

async function iceServers(): Promise<RTCIceServer[]> {
  try {
    const res = await fetch('/api/ice', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(4500) })
    const { iceServers } = await res.json()
    if (Array.isArray(iceServers)) return iceServers
  } catch { /* A direct connection can still work. */ }
  return []
}

/** Wait for the ways to reach this browser. Slow ones are left out if there are others. */
const gathered = (rtc: RTCPeerConnection) =>
  new Promise<void>((done) => {
    const since = performance.now()
    const timer = setInterval(() => {
      const waited = performance.now() - since
      const found = /a=candidate/.test(rtc.localDescription?.sdp ?? '')
      if (rtc.iceGatheringState !== 'complete' && rtc.signalingState !== 'closed' && !(found && waited > 4000) && waited < 10_000) return
      clearInterval(timer)
      done()
    }, 50)
  })

/**
 * A place in an online game: hosts one or joins one, connects to the other player's
 * browser, and falls back to the website's relay if that does not work. Call `beat`
 * often, also while the page is hidden.
 */
export class Link {
  foe: { id: string; name: string } | null = null
  /** Packets are getting through. */
  open = false
  path: Path | null = null
  /** Milliseconds there and back. */
  ping: number | null = null
  private token = crypto.randomUUID()
  private room: Room | null = null
  private ended = false
  private busy = false
  private calm = false
  private pollAt = 0
  private pingAt = 0
  private heard = 0
  private since = 0
  private rtc: RTCPeerConnection | null = null
  private channel: RTCDataChannel | null = null
  private relay: ReturnType<typeof connectRelay> | null = null
  private relayTold = false
  private ice = iceServers()

  constructor(private name: string, private on: Listener, private joining: string | null = null) {
    addEventListener('pagehide', this.leave)
  }

  get hosting() { return this.joining === null }
  /** Milliseconds since the other side was last heard. */
  get quiet() { return this.open ? performance.now() - this.heard : 0 }

  beat() {
    if (this.ended) return
    const now = performance.now()
    if (this.open && now - this.heard > SILENCE) return this.end('lost')
    if (now >= this.pingAt) {
      this.pingAt = now + (this.open ? 1000 : 300)
      this.send({ type: 'ping', time: now })
    }
    if (this.calm && this.quiet >= HUSH) {
      this.calm = false
      this.pollAt = now
    }
    if (!this.busy && now >= this.pollAt) {
      this.busy = true
      void this.poll().catch(() => 2500).then((wait) => {
        this.busy = false
        this.pollAt = performance.now() + wait
      })
    }
  }

  send(packet: { type: 'ping' | 'pong' | 'inputs' | 'snapshot' } & Record<string, unknown>) {
    if (this.relay) {
      if (this.foe) this.relay.send(JSON.stringify({ to: this.foe.id, packet }))
    } else if (this.channel?.readyState === 'open' && this.channel.bufferedAmount < 64_000) {
      try { this.channel.send(JSON.stringify(packet)) } catch { /* It closed just now. */ }
    }
  }

  /** Give the place up. */
  leave = () => {
    if (this.ended) return
    this.say('bye')
    if (this.room) void post({ action: 'leave', token: this.token, id: this.room.id }, { keepalive: true }).catch(() => {})
    this.close()
  }
  private say(word: string) {
    const packet = { type: this.hosting ? 'snapshot' : 'inputs', word } as const
    for (let i = 0; i < 3; i++) this.send(packet)
  }
  private close() {
    this.ended = true
    removeEventListener('pagehide', this.leave)
    // Let the last words out first.
    const { rtc, relay } = this
    setTimeout(() => { rtc?.close(); relay?.close() }, 200)
  }
  private end(why: End) {
    if (this.ended) return
    this.leave()
    this.on.end(why)
  }

  /** Forget a player who has left before the match, to wait for another. */
  private reset() {
    this.rtc?.close()
    this.relay?.close()
    this.rtc = this.channel = this.relay = null
    this.relayTold = this.open = false
    this.path = this.ping = null
  }

  /** Ask the website what is new. Returns how long to wait before asking again. */
  private async poll(): Promise<number> {
    const { token, name } = this
    const request = this.room ? { action: 'poll', id: this.room.id } : this.joining ? { action: 'join', id: this.joining, name } : { action: 'host', name }
    const res = await post({ ...request, token })
    if (!res.ok) throw new Error('unavailable')
    const room = (await res.json()) as RoomResponse
    if (this.ended) {
      // It was given up while the request was on its way.
      if (!('status' in room)) void post({ action: 'leave', token, id: room.id }, { keepalive: true }).catch(() => {})
      return 0
    }
    if ('status' in room) {
      if (this.open) {
        // The match goes on without the website for as long as the players hear each other.
        if (this.quiet > 2500) this.end('left')
        return 3000
      }
      if (this.hosting && this.room && room.status === 'gone') {
        // The page was asleep for so long that the game was taken off the list. Put it back.
        this.room = null
        this.reset()
        this.foe = null
        this.token = crypto.randomUUID()
        this.on.change()
        return 0
      }
      this.end(room.status === 'left' ? 'gone' : room.status)
      return 0
    }
    this.room = room
    if (room.foe?.id !== this.foe?.id) {
      if (this.open) {
        if (this.quiet > 2500) this.end('left')
        return 1500
      }
      this.reset()
      this.foe = room.foe && isName(room.foe.name) ? { id: room.foe.id, name: room.foe.name } : null
      this.since = performance.now()
      this.on.change()
    }
    if (!this.foe) return 1500
    await this.connect(room)
    this.calm = this.open && this.quiet < HUSH
    return !this.calm ? 700 : this.relay ? CALM.relay : CALM.direct
  }

  private async connect(room: Room) {
    const signal = room.foe?.signal
    const waited = performance.now() - this.since
    const able = typeof RTCPeerConnection !== 'undefined'
    if (!this.relay) {
      const broken = this.rtc?.connectionState === 'failed' || this.rtc?.connectionState === 'closed' || (this.open && this.quiet > 5000)
      if ((signal && 'relay' in signal) || !able || broken || (!this.open && waited > RTC_PATIENCE)) this.startRelay()
    }
    if (this.relay) {
      if (!this.relayTold) {
        this.relayTold = true
        await this.signal().catch(() => { this.relayTold = false })
      }
      if (!this.open && performance.now() - this.since > RELAY_PATIENCE) this.end('failed')
      return
    }
    // The guest offers and the host answers.
    const sdp = signal && 'sdp' in signal ? signal.sdp : null
    if (!this.rtc) {
      if (this.hosting && !sdp) return
      void this.call(sdp)
    } else if (!this.hosting && sdp && this.rtc.signalingState === 'have-local-offer') await this.rtc.setRemoteDescription({ type: 'answer', sdp }).catch(() => {})
  }

  private async call(offer: string | null) {
    // Hold the place, so that the next poll does not start another.
    const ice = await this.ice
    if (this.ended || this.rtc || this.relay || !this.foe) return
    const rtc = (this.rtc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...ice] }))
    const use = (channel: RTCDataChannel) => {
      this.channel = channel
      channel.onmessage = ({ data }) => {
        if (this.rtc !== rtc || typeof data !== 'string' || data.length > 12_000) return
        try { this.receive(JSON.parse(data)) } catch { /* Not a packet. */ }
      }
    }
    try {
      if (offer === null) {
        // A late packet is worth nothing: the next one repeats what is missing.
        use(rtc.createDataChannel('opposition', { ordered: false, maxRetransmits: 0 }))
        await rtc.setLocalDescription(await rtc.createOffer())
      } else {
        rtc.ondatachannel = ({ channel }) => use(channel)
        await rtc.setRemoteDescription({ type: 'offer', sdp: offer })
        await rtc.setLocalDescription(await rtc.createAnswer())
      }
      await gathered(rtc)
      if (this.rtc === rtc && !this.ended) await this.signal(rtc.localDescription?.sdp)
    } catch {
      if (this.rtc === rtc && !this.open && !this.ended) this.startRelay()
    }
  }

  private signal(sdp?: string) {
    return post({ action: 'signal', token: this.token, id: this.room!.id, sdp }).then((r) => { if (!r.ok) throw new Error('unavailable') })
  }

  private startRelay() {
    if (this.relay) return
    this.rtc?.close()
    this.rtc = this.channel = null
    this.path = 'Via server'
    if (!this.open) this.since = performance.now()
    this.relay = connectRelay(this.token, (from, packet) => { if (from === this.foe?.id) this.receive(packet) })
  }

  private receive(data: unknown) {
    if (this.ended || !data || typeof data !== 'object') return
    const p = data as Record<string, unknown>
    this.heard = performance.now()
    if (!this.open) {
      this.open = true
      this.on.change()
    }
    if (p.type === 'ping') this.send({ type: 'pong', time: p.time })
    else if (p.type === 'pong') {
      const ping = this.heard - Number(p.time)
      if (ping >= 0 && ping < 15_000) this.ping = this.ping === null ? ping : this.ping + (ping - this.ping) * 0.3
      if (!this.path) void this.findPath()
    } else if (p.word === 'bye') this.end('left')
    else this.on.packet(p)
  }

  private async findPath() {
    const stats = await this.rtc?.getStats()
    const all = [...(stats?.values() ?? [])]
    const pair = stats?.get(all.find((r) => r.type === 'transport')?.selectedCandidatePairId) ?? all.find((r) => r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded')
    if (!pair || this.relay) return
    const ends = [stats?.get(pair.localCandidateId), stats?.get(pair.remoteCandidateId)]
    this.path = ends.some((c) => c?.candidateType === 'relay') ? 'Relayed' : 'Direct'
  }
}

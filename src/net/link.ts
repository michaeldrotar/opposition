import { connectRelay } from './relay'
import { reached, Seat, unlessLost } from './lobby'
import { isName } from './names'
import type { Proof } from './witness'
import { beatMs, pickyMs, type Kind, type Room, type RoomResponse, type Way } from './room'

export type Path = 'Direct' | 'Relayed' | 'Via server'
/** `gone`: that game is no longer there. `full`: somebody else joined first. `busy`: too many open games. `account`: only for those who are signed in. `left`: the other player left. `lost`: the connection broke. `failed`: none could be made. */
export type End = 'gone' | 'full' | 'busy' | 'account' | 'past' | 'left' | 'lost' | 'failed'
export interface Listener {
  /** Somebody came or went, or the connection opened. */
  change: () => void
  packet: (p: Record<string, unknown>) => void
  end: (why: End) => void
}

/** Try the server if the browsers have not reached each other by then. */
const RTC_PATIENCE = 14_000
const RELAY_PATIENCE = 22_000
/** No word for this long ends a match. */
const SILENCE = 12_000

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
 * A place in an online game: hosts one, joins one or looks for one, connects to the other player's
 * browser, and falls back to the website's relay if that does not work. Call `beat`
 * often, also while the page is hidden.
 */
export class Link {
  foe: { id: string; name: string } | null = null
  /** Packets are getting through. */
  open = false
  path: Path | null = null
  hosting = false
  /** A ranked match has been played to the end, so that nobody can break it off any more. */
  settled = false
  /** That a ranked match has begun for the other player too. */
  proof: Proof | null = null
  /** Milliseconds there and back. */
  ping: number | null = null
  seat!: Seat
  room: Room | null = null
  /** Nobody at the same level was there, so anybody will do. */
  widened = false
  /** The latest from the website about this game. */
  private news: RoomResponse | null = null
  private unfollow = () => {}
  private ended = false
  private busy = false
  /** What the website knows about who can join. */
  private admits: Way
  /** Somebody else may have begun to wait while there was a player here. */
  private stale = false
  private lookAt = 0
  private widenAt = 0
  private beatAt = 0
  private pingAt = 0
  private heard = 0
  private since = 0
  private rtc: RTCPeerConnection | null = null
  private channel: RTCDataChannel | null = null
  private relay: ReturnType<typeof connectRelay> | null = null
  private relayTold = false
  private ice = iceServers()

  constructor(private name: string, private on: Listener, public way: Way, private kind?: Kind) {
    this.admits = way
    addEventListener('pagehide', this.leave)
    void this.enter()
  }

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
    // Without a connection they would pile up, and all arrive later.
    if (this.room && reached && now >= this.beatAt) {
      this.beatAt = now + beatMs
      void this.seat.beat().catch(() => {})
    }
    if (!this.busy && now >= this.lookAt) {
      this.busy = true
      void this.look().catch(() => {}).then(() => {
        this.busy = false
        this.lookAt = performance.now() + 500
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
  leave = () => this.part(false)
  /** `lost`: not by choice. */
  part(lost: boolean) {
    if (this.ended) return
    this.say('bye')
    if (this.room) void this.seat.leave(this.room.ranked?.match, lost, this.proof).catch(() => {})
    this.close()
  }
  private say(word: string) {
    const packet = { type: this.hosting ? 'snapshot' : 'inputs', word } as const
    for (let i = 0; i < 3; i++) this.send(packet)
  }
  private close() {
    this.ended = true
    this.unfollow()
    removeEventListener('pagehide', this.leave)
    // Let the last words out first.
    const { rtc, relay } = this
    setTimeout(() => { rtc?.close(); relay?.close() }, 200)
  }
  end(why: End) {
    if (this.ended) return
    this.part(true)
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

  /** Take a place in the game, and hear from the website whenever something changes there. */
  private async enter() {
    const seat = (this.seat = new Seat(this.name, this.kind))
    this.admits = this.way
    this.stale = false
    const taken = seat.take(this.way)
    // It was given up while the request was on its way.
    void taken.then((room) => { if (this.ended && 'id' in room) void seat.leave().catch(() => {}) }, () => {})
    // A lobby comes about once there is a connection. A game that was picked may be over by then.
    const room = await (typeof this.way === 'object' ? unlessLost(taken) : taken).catch(() => null)
    if (this.ended) return
    if (!room || 'status' in room) return this.end(room?.status ?? 'failed')
    this.beatAt = performance.now() + beatMs
    this.widenAt = performance.now() + pickyMs
    this.widened = false
    this.settle(room)
  }
  private settle(room: Room) {
    this.room = room
    this.hosting = room.self === room.hostId
    this.on.change()
    this.unfollow()
    this.unfollow = this.seat.follow((news) => {
      this.news = news
      this.lookAt = 0
    })
  }

  /** Let anybody join from now on, or only a friend. */
  admit(anybody: boolean) {
    this.way = anybody ? 'host' : 'private'
    this.lookAt = 0
  }
  /** Tell the website who can join, which can lead to somebody who is waiting. */
  private async invite() {
    const { way } = this
    this.widenAt = performance.now() + 5000
    const room = await (way === 'rank' ? this.seat.widen() : this.seat.admit(way === 'host')).catch(() => null)
    if (this.ended || !room || 'status' in room) return
    if (way === 'rank') this.widened = true
    this.admits = way
    this.stale = false
    this.news = room
    this.settle(room)
  }

  /** Act on what the website said last, and on how the connection is doing. */
  private async look() {
    const { news } = this
    if (!news) return
    if ('status' in news) {
      // The match goes on without the website for as long as the players hear each other. A ranked one has been broken off.
      if (this.room?.ranked?.match && !this.settled) return this.end('left')
      if (this.open) return this.quiet > 2500 ? this.end('left') : undefined
      if (!this.hosting) return this.end('gone')
      // The page was asleep for so long that the game was taken off the list. Put it back.
      this.unfollow()
      this.room = this.news = this.foe = null
      this.reset()
      this.on.change()
      return this.enter()
    }
    if (news.foe?.id !== this.foe?.id) {
      if (this.room?.ranked?.match && !this.settled) return this.end('left')
      this.room = news
      if (this.open) return this.quiet > 2500 ? this.end('left') : undefined
      this.reset()
      this.foe = news.foe && isName(news.foe.name) ? { id: news.foe.id, name: news.foe.name } : null
      this.since = performance.now()
      this.stale = !news.foe
      this.on.change()
    }
    // Its week can get other rules while it waits.
    const other = this.room?.custom !== news.custom
    this.room = news
    if (other) this.on.change()
    if (!news.foe && (news.picky ? performance.now() >= this.widenAt : this.stale || this.admits !== this.way)) return this.invite()
    if (this.foe) await this.connect(news)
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
        await this.seat.signal().catch(() => { this.relayTold = false })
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
      if (this.rtc === rtc && !this.ended) await this.seat.signal(rtc.localDescription?.sdp)
    } catch {
      if (this.rtc === rtc && !this.open && !this.ended) this.startRelay()
    }
  }

  private startRelay() {
    if (this.relay) return
    this.rtc?.close()
    this.rtc = this.channel = null
    this.path = 'Via server'
    if (!this.open) this.since = performance.now()
    this.relay = connectRelay(this.seat.pass, (from, packet) => { if (from === this.foe?.id) this.receive(packet) })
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

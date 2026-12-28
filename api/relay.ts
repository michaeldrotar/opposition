/** Carries packets between two players when their browsers cannot reach each other. */
import { createServer, type IncomingMessage } from 'node:http'
import { createClient } from '@vercel/postgres'
import { WebSocketServer, type WebSocket } from 'ws'
import { z } from 'zod'
import { findPlayer } from '../server/game.js'
import { store } from '../server/store.js'

export const config = { maxDuration: 300 }

const maxPacket = 6500
const maxBuffered = 32_000
const busName = 'opposition_relay'
const authMessage = z.object({ token: z.uuid() })
const relayMessage = z.object({
  to: z.uuid(),
  packet: z
    .object({ type: z.enum(['ping', 'pong', 'inputs', 'snapshot']) })
    .passthrough(),
})
type Link = { room: string; id: string; hostId: string }
type Event = z.infer<typeof relayMessage> & {
  room: string
  from: string
  hostId: string
}
type Listener = { link: Link; socket: WebSocket }

const member = async (token: string): Promise<Link | undefined> =>
  findPlayer(await store.all(), token, Date.now())

const listeners = new Map<string, Listener>()
let bus: ReturnType<typeof createClient> | undefined
let busReady: Promise<unknown> | undefined
let queued = 0
let sockets = 0

function deliver({ room, from, to, hostId, packet }: Event) {
  const target = listeners.get(to)
  if (
    !target ||
    target.link.room !== room ||
    target.link.hostId !== hostId ||
    target.socket.readyState !== 1
  )
    return false
  if (target.socket.bufferedAmount < maxBuffered) {
    target.socket.send(JSON.stringify({ from, packet }))
  }
  return true
}

function listen() {
  if (busReady) return busReady
  const client = createClient()
  bus = client
  function disconnected() {
    if (bus !== client) return
    bus = undefined
    busReady = undefined
    for (const { socket } of Array.from(listeners.values())) {
      socket.close(1012, 'Relay reconnecting')
    }
    void client.end().catch(() => undefined)
  }
  client.on('notification', ({ payload }) => {
    if (payload) deliver(JSON.parse(payload) as Event)
  })
  client.on('error', disconnected)
  busReady = client
    .connect()
    .then(() => client.query(`LISTEN ${busName}`))
    .catch((error) => {
      disconnected()
      throw error
    })
  return busReady
}

function handleSocket(socket: WebSocket) {
  sockets++
  let token = ''
  let link: Link | undefined
  let received = 0
  let rateSince = Date.now()
  const authTimeout = setTimeout(
    () => socket.close(1008, 'Join required'),
    8000,
  )
  let refresh: ReturnType<typeof setInterval> | undefined

  function close() {
    sockets--
    clearTimeout(authTimeout)
    clearInterval(refresh)
    if (link && listeners.get(link.id)?.socket === socket)
      listeners.delete(link.id)
    if (!sockets && bus) {
      const closing = bus
      bus = undefined
      busReady = undefined
      void closing.end().catch(() => undefined)
    }
  }

  async function authenticate(candidate: string) {
    token = candidate
    const found = await member(token)
    if (!found) return socket.close(1008, 'Join the arena first')
    await listen()
    if (socket.readyState !== 1) return
    link = found
    // A replacement socket can take over a player without changing the match.
    const previous = listeners.get(link.id)
    listeners.set(link.id, { link, socket })
    socket.send(JSON.stringify({ ready: true }))
    previous?.socket.close(1000, 'Replaced')
    clearTimeout(authTimeout)
    refresh = setInterval(() => {
      void member(token)
        .then((current) => {
          if (
            !current ||
            current.room !== link?.room ||
            current.id !== link.id ||
            current.hostId !== link.hostId
          ) {
            socket.close(1008, 'Room changed')
          }
        })
        .catch(() => socket.close(1012, 'Room unavailable'))
    }, 25_000)
  }

  socket.on('close', close)
  socket.on('error', () => socket.close(1011, 'Relay error'))
  socket.on('message', (data, binary) => {
    if (binary) return
    const now = Date.now()
    if (now - rateSince > 1000) {
      rateSince = now
      received = 0
    }
    if (++received > 140) return

    let decoded
    try {
      decoded = JSON.parse(data.toString())
    } catch {
      return
    }
    if (!link) {
      if (token) return
      const auth = authMessage.safeParse(decoded)
      if (!auth.success) return socket.close(1008, 'Join required')
      void authenticate(auth.data.token).catch(() =>
        socket.close(1012, 'Relay unavailable'),
      )
      return
    }

    const message = relayMessage.safeParse(decoded)
    if (!message.success) return
    const { to, packet } = message.data
    const hosting = link.id === link.hostId
    if (
      to === link.id ||
      (!hosting && to !== link.hostId) ||
      (hosting && packet.type === 'inputs') ||
      (!hosting && packet.type === 'snapshot')
    )
      return

    const event: Event = {
      room: link.room,
      from: link.id,
      hostId: link.hostId,
      to,
      packet,
    }
    if (deliver(event) || !bus || queued >= 12) return
    const wire = JSON.stringify(event)
    if (Buffer.byteLength(wire) >= 8000) return
    queued++
    void bus.sql`SELECT pg_notify(${busName}, ${wire})`
      .catch(() => undefined)
      .finally(() => {
        queued--
      })
  })
}

const server = createServer((_, response) => response.writeHead(426).end())
new WebSocketServer({
  server,
  maxPayload: maxPacket,
  verifyClient: ({ origin, req }: { origin?: string; req: IncomingMessage }) =>
    origin?.replace(/^https?:\/\//, '') === req.headers.host,
}).on('connection', handleSocket)

export default server

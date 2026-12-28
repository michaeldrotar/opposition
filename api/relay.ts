/**
 * Carries packets between two players when their browsers cannot reach each other.
 * Both have to be on the same server for that. If they are not, they connect again
 * until they are: see src/net/relay.ts.
 */
import { createServer, type IncomingMessage } from 'node:http'
import { ConvexHttpClient } from 'convex/browser'
import { WebSocketServer, type WebSocket } from 'ws'
import { z } from 'zod'
import { api } from '../convex/_generated/api.js'

export const config = { maxDuration: 300 }

const maxPacket = 6500
const maxBuffered = 32_000
const authMessage = z.object({ token: z.uuid() })
const relayMessage = z.object({
  to: z.string(),
  packet: z
    .object({ type: z.enum(['ping', 'pong', 'inputs', 'snapshot']) })
    .passthrough(),
})
type Seat = { room: string; id: string; hostId: string }

const listeners = new Map<string, { seat: Seat; socket: WebSocket }>()

function handleSocket(socket: WebSocket) {
  let token = ''
  let seat: Seat | undefined
  let received = 0
  let rateSince = Date.now()
  const authTimeout = setTimeout(
    () => socket.close(1008, 'Join required'),
    8000,
  )

  async function authenticate(candidate: string) {
    token = candidate
    const games = new ConvexHttpClient(process.env.VITE_CONVEX_URL!)
    const found = await games.query(api.games.seat, { token })
    if (!found) return socket.close(1008, 'Join a game first')
    if (socket.readyState !== 1) return
    seat = found
    // A replacement socket can take over a player without changing the match.
    const previous = listeners.get(seat.id)
    listeners.set(seat.id, { seat, socket })
    socket.send(JSON.stringify({ ready: true }))
    previous?.socket.close(1000, 'Replaced')
    clearTimeout(authTimeout)
  }

  socket.on('close', () => {
    clearTimeout(authTimeout)
    if (seat && listeners.get(seat.id)?.socket === socket)
      listeners.delete(seat.id)
  })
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
    if (!seat) {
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
    const hosting = seat.id === seat.hostId
    const target = listeners.get(to)?.socket
    if (
      !target ||
      to === seat.id ||
      listeners.get(to)?.seat.room !== seat.room ||
      (hosting && packet.type === 'inputs') ||
      (!hosting && packet.type === 'snapshot') ||
      target.readyState !== 1 ||
      target.bufferedAmount >= maxBuffered
    )
      return
    target.send(JSON.stringify({ from: seat.id, packet }))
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

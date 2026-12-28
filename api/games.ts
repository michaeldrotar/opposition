import { signalLimit } from '../src/net/room.js'
import type { RoomResponse } from '../src/net/room.js'
import { changeGame, newGame, openGames, requestSchema } from '../server/game.js'
import { store } from '../server/store.js'

const maxOpen = 100

function reply(body: RoomResponse | { games: ReturnType<typeof openGames> }) {
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const { headers } = request
  const origin = headers.get('origin')
  if (origin && origin.replace(/^https?:\/\//, '') !== headers.get('host'))
    return new Response(null, { status: 403 })
  try {
    const body = await request.text()
    if (body.length > signalLimit * 2)
      return new Response(null, { status: 413 })
    const parsed = requestSchema.safeParse(JSON.parse(body))
    if (!parsed.success) return new Response(null, { status: 400 })
    const wanted = parsed.data

    if (wanted.action === 'list')
      return reply({ games: openGames(await store.all(), Date.now()) })
    if (wanted.action === 'host') {
      const now = Date.now()
      if (openGames(await store.all(), now).length >= maxOpen)
        return reply({ status: 'busy' })
      const game = newGame(wanted.token, wanted.name, now)
      await store.add(game)
      return reply({ id: game.id, self: game.host.id, hostId: game.host.id })
    }
    // Two people can join at once: whoever loses the race asks again.
    for (let attempt = 0; attempt < 10; attempt++) {
      const stored = await store.read(wanted.id)
      const { response, game } = changeGame(stored?.game, wanted, Date.now())
      if (!stored || game === undefined) return reply(response)
      if (await store.write(wanted.id, stored.version, game))
        return reply(response)
    }
  } catch (error) {
    if (error instanceof SyntaxError) return new Response(null, { status: 400 })
    console.error('Opposition games unavailable', (error as Error).name)
  }
  return new Response(null, { status: 503 })
}

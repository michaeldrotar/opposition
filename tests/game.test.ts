import { expect, it } from 'vitest'
import { changeGame, findPlayer, leaseMs, newGame, openGames } from '../server/game.js'
import type { Game } from '../server/game.js'

const host = '11111111-1111-4111-8111-111111111111'
const guest = '22222222-2222-4222-8222-222222222222'
const third = '33333333-3333-4333-8333-333333333333'
const start = 1_000_000

function ask(
  game: Game | undefined,
  token: string,
  action: 'join' | 'poll' | 'leave' | 'signal',
  { at = start, sdp }: { at?: number; sdp?: string } = {},
) {
  const seat = { token, id: game?.id ?? host }
  const request =
    action === 'join'
      ? { ...seat, action, name: 'Red Otter' }
      : { ...seat, action, sdp }
  const result = changeGame(game, request, at)
  return {
    ...result,
    game: result.game === undefined ? game : result.game ?? undefined,
  }
}

const open = () => newGame(host, 'Blue Hippopotamus', start)

it('lists a game until somebody joins, and again once they leave', () => {
  const alone = open()
  const listed = [{ id: alone.id, name: 'Blue Hippopotamus' }]
  expect(openGames([alone], start)).toEqual(listed)
  const joined = ask(alone, guest, 'join').game!
  expect(openGames([joined], start)).toEqual([])
  const left = ask(joined, guest, 'leave').game!
  expect(openGames([left], start)).toEqual(listed)
})

it('takes a game off the list when its host leaves or goes silent', () => {
  const game = open()
  expect(ask(game, host, 'leave').game).toBeUndefined()
  expect(openGames([game], start + leaseMs)).toEqual([])
  expect(ask(game, guest, 'join', { at: start + leaseMs }).response).toEqual({
    status: 'gone',
  })
})

it('shows both players each other and passes on what they need to connect', () => {
  let { game } = ask(open(), guest, 'join')
  game = ask(game, guest, 'signal', { sdp: 'v=0 offer' }).game
  const seenByHost = ask(game, host, 'poll').response
  expect(seenByHost).toMatchObject({
    foe: { name: 'Red Otter', signal: { sdp: 'v=0 offer' } },
  })
  game = ask(game, host, 'signal').game
  const seenByGuest = ask(game, guest, 'poll').response
  expect(seenByGuest).toMatchObject({
    foe: { name: 'Blue Hippopotamus', signal: { relay: true } },
  })
  expect(JSON.stringify([seenByHost, seenByGuest])).not.toMatch(
    new RegExp(`${host}|${guest}`),
  )
})

it('has room for two', () => {
  const { game } = ask(open(), guest, 'join')
  expect(ask(game, third, 'join').response).toEqual({ status: 'full' })
  expect(ask(game, third, 'poll').response).toEqual({ status: 'gone' })
  expect(ask(game, third, 'leave').response).toEqual({ status: 'gone' })
})

it('gives the place of a guest who went silent to the next', () => {
  let { game } = ask(open(), guest, 'join')
  game = ask(game, host, 'signal', { sdp: 'v=0 answer' }).game
  game = ask(game, host, 'poll', { at: start + leaseMs - 1 }).game
  const { response } = ask(game, third, 'join', { at: start + leaseMs })
  expect(response).toMatchObject({ foe: { name: 'Blue Hippopotamus' } })
  expect(response).not.toHaveProperty('foe.signal.sdp')
})

it('finds which game a player is in for the relay', () => {
  const { game } = ask(open(), guest, 'join')
  const found = findPlayer([open(), game!], guest, start)
  expect(found).toEqual({
    room: game!.id,
    id: game!.guest!.id,
    hostId: game!.host.id,
  })
  expect(findPlayer([game!], third, start)).toBeUndefined()
})

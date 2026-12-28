import { expect, it } from 'vitest'
import { Bot, LEVELS } from '../src/core/bots'
import { Match, ONLINE } from '../src/core/sim'
import { Duel } from '../src/net/duel'
import { fromFilm, newKeys, publicKey, signed, Witness, type Seal } from '../src/net/witness'

/** Two players finish a match. `tamper` changes what the guest signs on the way to the host. */
async function play(tamper = (seal: Seal | null) => seal) {
  const keys = [await newKeys(), await newKeys()]
  const publicKeys = [await publicKey(keys[0]), await publicKey(keys[1])]
  const sides = [false, true].map((flip, i) => {
    const duel = new Duel(3, flip)
    return { duel, bot: new Bot(LEVELS[i * 6], 0, i), witness: new Witness('match', keys[i], publicKeys[1 - i], flip, duel) }
  })
  const [host, guest] = sides
  for (let tick = 0, after = 0; after < 9; tick++) {
    for (const { duel, bot } of sides) duel.step(bot.think(duel.live))
    if (tick % 4) continue
    guest.duel.receive(host.duel.packet())
    host.duel.receive(guest.duel.packet())
    for (const { witness } of sides) await witness.beat()
    guest.witness.receive(host.witness.seal)
    host.witness.receive(tamper(guest.witness.seal))
    if (host.duel.sure.winner !== null && guest.duel.sure.winner !== null) after++
  }
  return { host, guest, publicKeys }
}

it('leaves both players with the same whole match, signed by the other', async () => {
  const { host, guest, publicKeys } = await play()
  const [a, b] = [host.witness.finished!, guest.witness.finished!]
  expect(new Uint8Array(a.film)).toEqual(new Uint8Array(b.film))
  expect(await signed(publicKeys[1], 'match', a.film, a.signature)).toBe(true)
  expect(await signed(publicKeys[0], 'match', b.film, b.signature)).toBe(true)
  expect(await signed(publicKeys[1], 'another match', a.film, a.signature)).toBe(false)
  const replay = new Match(3, ONLINE)
  for (const inputs of fromFilm(a.film)!) replay.step(...inputs)
  expect(replay.score).toEqual(host.duel.sure.score)
})

it('has no proof of a match whose end the other player did not sign', async () => {
  const { host } = await play((seal) => seal && [seal[0], btoa('x'.repeat(64))])
  expect(host.witness.finished).toBeNull()
})

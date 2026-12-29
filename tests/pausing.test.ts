import { expect, it } from 'vitest'
import { pausing } from '../src/play/pausing'

const duel = { holder: null, pauses: 3, ownFor: 0 }
type Case = [string, Parameters<typeof pausing>[0], icon: string, text: string, blocked: boolean]

it.each<Case>([
  ['against an AI', { mode: 'play' }, 'pause', '', false],
  ['online, with how many are left', { mode: 'play', duel: { ...duel, pauses: 2 } }, 'pause', '2 left', false],
  ['with none left, where it still opens the menu', { mode: 'play', duel: { ...duel, pauses: 0 } }, 'pause', 'No pauses left', false],
  ['before the match', { mode: 'found', duel }, 'pause', 'Not started yet', true],
  ['after the last point', { mode: 'play', duel, over: true }, 'pause', 'Match over', true],
  ['during this player’s pause', { mode: 'pause', duel: { ...duel, holder: 0 } }, 'play', '', false],
  ['during a pause that is still the other player’s', { mode: 'pause', duel: { ...duel, holder: 1, ownFor: 700 }, foe: 'Red Otter' }, 'play', 'Resume in 12 s', true],
  ['once either can end it', { mode: 'pause', duel: { ...duel, holder: 1 }, foe: 'Red Otter' }, 'play', '', false],
])('says what the pause button does: %s', (_, state, icon, text, blocked) => {
  expect(pausing(state)).toMatchObject({ icon, text, blocked })
})

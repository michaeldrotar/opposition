import { expect, it } from 'vitest'
import { HOLIDAYS } from '../src/core/weekly'
import { alike, leaves, opens, waits, type Lobby } from '../src/play/lobbies'

const midnight = HOLIDAYS.find(({ name }) => name === 'Midnight')!.custom
const eclipse = HOLIDAYS.find(({ name }) => name === 'Eclipse')!.custom
const unranked: Lobby = { way: 'host', rules: '' }
const friend: Lobby = { way: 'private', rules: '' }
const ranked: Lobby = { way: 'rank', rules: '' }
const custom: Lobby = { way: 'host', rules: 'points:3' }
const weekly: Lobby = { way: 'host', rules: midnight, mode: 'weekly' }

it.each([
  ['unranked', unranked, 'Looking for an unranked match', 'Leave your unranked lobby?', 'look for an unranked match'],
  ['ranked', ranked, 'Looking for a ranked match', 'Leave your ranked lobby?', 'look for a ranked match'],
  ['a friend', friend, 'Waiting for your friend', 'Leave your unranked lobby?', 'invite a friend to an unranked match'],
  ['custom', custom, 'Custom game open', 'Leave your custom lobby?', 'open a new custom lobby'],
  ['weekly', weekly, 'Looking for a Midnight match', 'Leave your Midnight lobby?', 'look for a Midnight match'],
  ['another week', { ...weekly, rules: eclipse }, 'Looking for an Eclipse match', 'Leave your Eclipse lobby?', 'look for an Eclipse match'],
])('says what a lobby is for: %s', (_, lobby, ...said) => {
  expect([waits(lobby), leaves(lobby), opens(lobby)]).toEqual(said)
})

it('takes another lobby for another kind of game, but not to invite a friend', () => {
  expect(alike(unranked, friend)).toBe(true)
  for (const other of [ranked, custom, weekly]) expect(alike(unranked, other)).toBe(false)
  expect(alike(custom, { ...custom, rules: 'points:5' })).toBe(false)
  expect(alike(weekly, { ...weekly, mode: undefined })).toBe(false)
})

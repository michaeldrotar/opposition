import { expect, it } from 'vitest'
import { alike, leaves, opens, stands, waits, type Lobby, type Stage } from '../src/play/lobbies'

const unranked: Lobby = { way: 'host', custom: '' }
const friend: Lobby = { way: 'private', custom: '' }
const ranked: Lobby = { way: 'rank', custom: '' }
const custom: Lobby = { way: 'host', custom: 'points:3' }
const weekly: Lobby = { way: 'host', custom: 'light:ball', mode: 'weekly', week: 1, name: 'Midnight' }
const holiday: Lobby = { ...weekly, mode: 'holiday', week: undefined }

it.each([
  ['unranked', unranked, 'Looking for an unranked match', 'Leave your unranked lobby?', 'look for an unranked match'],
  ['ranked', ranked, 'Looking for a ranked match', 'Leave your ranked lobby?', 'look for a ranked match'],
  ['a friend', friend, 'Waiting for your friend', 'Leave your unranked lobby?', 'invite a friend to an unranked match'],
  ['custom', custom, 'Custom game open', 'Leave your custom lobby?', 'open a new custom lobby'],
  ['weekly', weekly, 'Looking for a Midnight match', 'Leave your Midnight lobby?', 'look for a Midnight match'],
  ['another week', { ...weekly, name: 'Eclipse' }, 'Looking for an Eclipse match', 'Leave your Eclipse lobby?', 'look for an Eclipse match'],
  ['a holiday', holiday, 'Looking for a Midnight match', 'Leave your Midnight lobby?', 'look for a Midnight match'],
  ['an unknown week', { ...weekly, name: undefined }, 'Looking for a Weekly match', 'Leave your Weekly lobby?', 'look for a Weekly match'],
])('says what a lobby is for: %s', (_, lobby, ...said) => {
  expect([waits(lobby), leaves(lobby), opens(lobby)]).toEqual(said)
})

it.each<[Stage, Lobby, string, string]>([
  ['waiting', unranked, 'Unranked lobby', 'Looking for a player'],
  ['waiting', friend, 'Unranked lobby', 'Waiting for your friend'],
  ['waiting', ranked, 'Ranked lobby', 'Looking for a player'],
  ['waiting', custom, 'Custom lobby', 'Looking for a player'],
  ['waiting', weekly, 'Midnight lobby', 'Looking for a player'],
  ['offline', friend, 'Unranked lobby', 'Not connected'],
  ['here', weekly, 'Red Otter', 'Is here'],
  ['connecting', weekly, 'Red Otter', 'Connecting'],
  ['starting', weekly, 'Red Otter', 'Match starting'],
  ['ended', weekly, 'Midnight lobby', 'Search ended'],
])('says at the top how a lobby stands: %s', (stage, lobby, ...said) => {
  expect(stands(stage, lobby, 'Red Otter').map((text) => text.replaceAll('\u00a0', ' '))).toEqual(said)
})

it('takes another lobby for another kind of game, but not to invite a friend', () => {
  expect(alike(unranked, friend)).toBe(true)
  for (const other of [ranked, custom, weekly]) expect(alike(unranked, other)).toBe(false)
  expect(alike(custom, { ...custom, custom: 'points:5' })).toBe(false)
  for (const other of [{ ...weekly, mode: undefined }, { ...weekly, week: 2 }, holiday]) expect(alike(weekly, other)).toBe(false)
})

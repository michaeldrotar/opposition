import { FIRST, LAST, MANY } from '../core/bots'
import { canMeet, reached } from '../net/lobby'
import { NEEDS, off } from './cards'

/**
 * Who to play with, the same for every kind of game: somebody online, a friend or an AI.
 * `anybody`: what looking for one is called and says here.
 * `main`: whether that is the first choice. It is the AI if nobody can be met.
 */
export const opponents = ([name, note] = ['Find a player', 'Meet whoever is online next'], main = true) => {
  const first = ' data-first class="main"'
  const met = canMeet && reached
  return `${canMeet ? `
        <button data-do="anybody"${main && met ? first : ''}${off('anybody')}><b>${name}</b><small>${met ? note : NEEDS}</small></button>
        <button data-do="friend"${off('friend')}><b>Invite a friend</b><small>${met ? 'Send them a link or a code' : NEEDS}</small></button>` : ''}
        <button data-do="bots"${met ? '' : first}><b>Against AI</b><small>${MANY[0].toUpperCase()}${MANY.slice(1)} rivals, from ${FIRST} to ${LAST}</small></button>`
}

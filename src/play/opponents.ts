import { FIRST, LAST, MANY } from '../core/bots'

/**
 * Who to play with, the same for every kind of game: somebody online, a friend or an AI.
 * `online`: there is a way to meet other players. `anybody`: what looking for one is called and says here.
 * `main`: whether that, or the AI if nobody can be met, is the first choice. `ai`: what the AI says.
 */
export const opponents = (online: boolean, [name, note] = ['Find a player', 'Meet whoever is online next'], main = true, ai = `${MANY[0].toUpperCase()}${MANY.slice(1)} rivals, from ${FIRST} to ${LAST}`) => {
  const first = main ? ' data-first class="main"' : ''
  return `${online ? `
        <button data-do="anybody"${first}><b>${name}</b><small>${note}</small></button>
        <button data-do="friend"><b>Invite a friend</b><small>Send them a link or a code</small></button>` : ''}
        <button data-do="bots"${online ? '' : first}><b>Against AI</b><small>${ai}</small></button>`
}

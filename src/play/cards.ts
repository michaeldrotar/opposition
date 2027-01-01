import { canMeet, reached } from '../net/lobby'
import { icon } from './icons'

/** What only works with a connection. */
const ONLINE = ['rank', 'anybody', 'unranked', 'friend', 'another', 'research', 'code', 'accept', 'signIn', 'part']
/** Such a button does nothing for now. It stays where it is, and works again by itself. */
export const stopped = (does?: string) => canMeet && !reached && ONLINE.includes(does ?? '')
export const off = (does: string) => (stopped(does) ? ' aria-disabled="true"' : '')
export const NEEDS = 'Needs an internet connection'

/** `does` is what it is for. `first`: it is what the screen leads to, and has the focus at once. `more`: other attributes. */
export const button = (does: string, text: string, first = false, more = '') => `<button data-do="${does}"${first ? ' data-first class="main"' : ''}${more}${off(does)}>${text}</button>`
export const row = (...buttons: string[]) => `<div class="row">${buttons.join('')}</div>`
export const BACK = button('back', `${icon('<path d="M14.5 5.5L8 12l6.5 6.5"/>')}Back`, false, ' class="back"')
/** A screen. `kind`: more classes. `stuck`: there is no way back. */
export const card = (title: string, html: string, { kind = '', stuck = false } = {}) => `
    <section class="card${kind && ` ${kind}`}">${stuck ? '' : BACK}
      <h2>${title}</h2>${html}
    </section>`

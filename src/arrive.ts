/**
 * Takes in the saves that a link from the game's old address brings. Every page loads it first.
 * The game itself also asks the old address for them, in a hidden frame, until that has answered once.
 */
import { collect, SECOND, take } from './moved'

const { hash, hostname, pathname, search } = location
let rest = hash
/** What the old address keeps. `leave.ts` tells before its page has loaded, so without a word by then it can't be reached. */
const ask = () => new Promise<string | null>((done) => {
  const frame = Object.assign(document.createElement('iframe'), { src: `${SECOND.from}/moved`, hidden: true })
  addEventListener('message', ({ source, origin, data }) => {
    if (source === frame.contentWindow && origin === SECOND.from && typeof data === 'string') done(data)
  })
  frame.onload = () => setTimeout(() => { done(null); frame.remove() }, 250)
  document.body.append(frame)
})
try {
  rest = take(SECOND, hash, document.referrer, localStorage, (q) => confirm(q))
  if (hostname === 'parallaxduel.stayputgames.com' && /^\/play\b/.test(pathname)) await collect(localStorage, navigator.onLine, ask)
} catch { /* Without storage there is nothing to keep. */ }

if (rest !== hash) {
  history.replaceState(null, '', pathname + search)
  if (rest) location.replace(rest)
}

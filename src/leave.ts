/** Sends players on from the game's old address, with their saves. In a frame of the new address, it only tells what they are. Nothing is deleted here. */
import { FIRST, pack, take } from './moved'

const HOME = 'https://parallaxduel.stayputgames.com'
const { hash, pathname, search } = location
if (parent !== self) parent.postMessage(pack(localStorage), HOME)
else {
  let end = hash
  try {
    end = pack(localStorage, take(FIRST, hash, document.referrer, localStorage, (q) => confirm(q)))
  } catch { /* A browser that blocks storage has no saves to bring. */ }
  const link = document.querySelector('a')!
  // vercel.json puts /moved before the path.
  link.href = `${HOME}${pathname.replace(/^\/moved\b/, '') || '/'}${search}${end}`
  location.replace(link.href)
}

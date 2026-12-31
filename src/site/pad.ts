/** The game's menu leads to these pages. A controller scrolls them with a stick, and the button that goes back in the game leads back to it. */
import { buttonsOf, openPads } from 'stubworks/pad'
import { steer } from '../play/pad'

const fromGame = document.referrer.startsWith(`${location.origin}/play`)
const pads = openPads({ standard: true })
function frame(now: number) {
  requestAnimationFrame(frame)
  const pad = pads.read(now)
  if (!pad || !document.hasFocus()) return
  scrollBy({ top: (steer(pad.y) + steer(pad.gamepad.axes[3] ?? 0)) * 24, behavior: 'instant' })
  if (pad.pressed[buttonsOf(pad.gamepad.id).back] && fromGame) location.assign('/play')
}
addEventListener('gamepadconnected', () => requestAnimationFrame(frame), { once: true })

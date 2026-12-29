/** The game's menu leads to these pages. A controller scrolls them with a stick, and the button that goes back in the game leads back to it. */
import { buttonsOf, steer } from '../play/pad'

const fromGame = document.referrer.startsWith(`${location.origin}/play`)
let held = false
function frame() {
  requestAnimationFrame(frame)
  let back = false
  for (const pad of navigator.getGamepads()) {
    if (pad?.mapping !== 'standard' || !document.hasFocus()) continue
    scrollBy({ top: (steer(pad.axes[1]) + steer(pad.axes[3] ?? 0)) * 24, behavior: 'instant' })
    back ||= pad.buttons[buttonsOf(pad.id).back].pressed
  }
  if (back && !held && fromGame) location.assign('/play')
  held = back
}
addEventListener('gamepadconnected', frame, { once: true })

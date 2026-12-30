import { PAUSE, PLAY } from '../play/icons'

export const calm = matchMedia('(prefers-reduced-motion: reduce)')

/**
 * Make a button of a picture that moves, to pause and play it. `move` is told when to, which is never while it is out of sight.
 * As on a video, an icon in the middle of `spot` shows what a press did and fades out. It stays where nobody has paused it, such as with reduced motion.
 * What this returns plays or pauses it too.
 */
export function moving(place: HTMLElement, what: string, move: (go: boolean) => void, spot = place) {
  const button = document.createElement('button')
  button.className = 'press'
  place.append(button)
  const mark = document.createElement('div')
  mark.className = 'mark'
  mark.ariaHidden = 'true'
  spot.append(mark)
  let on = false
  /** Somebody has paused it, so only somebody plays it again. */
  let held = false
  let seen = false
  const set = (to: boolean) => {
    on = to
    held &&= !on
    button.ariaLabel = `${on ? 'Pause' : 'Play'} ${what}`
    place.classList.toggle('waiting', !on && !held)
    for (const old of mark.getAnimations()) old.cancel()
    mark.innerHTML = PLAY
    move(on && seen)
  }
  button.onclick = () => {
    held = on
    set(!on)
    mark.innerHTML = on ? PLAY : PAUSE
    const [from, to] = calm.matches ? [1, 1] : [0.8, 1.3]
    mark.animate([{ opacity: 1, scale: from }, { opacity: 1, offset: 0.3 }, { opacity: 0, scale: to }], 800)
  }
  calm.addEventListener('change', () => set(!calm.matches && !held))
  new IntersectionObserver((all) => { seen = all.at(-1)!.isIntersecting; move(on && seen) }).observe(place)
  set(!calm.matches)
  return set
}

import { PAUSE, PLAY } from '../play/icons'

export const calm = matchMedia('(prefers-reduced-motion: reduce)')

/**
 * Make a button of a picture that moves, to pause and play it. `move` is told when to, which is never while it is out of sight.
 * With reduced motion it starts paused. What this returns plays or pauses it too.
 */
export function moving(place: HTMLElement, what: string, move: (go: boolean) => void) {
  place.insertAdjacentHTML('beforeend', '<b class="block" aria-hidden="true">Paused</b><button class="press"></button>')
  const button = place.querySelector<HTMLButtonElement>('.press')!
  let on = false
  /** Somebody has paused it, so only somebody plays it again. */
  let held = false
  let seen = false
  const set = (to: boolean) => {
    on = to
    held &&= !on
    place.classList.toggle('paused', !on)
    button.ariaLabel = `${on ? 'Pause' : 'Play'} ${what}`
    button.innerHTML = on ? PAUSE : PLAY
    move(on && seen)
  }
  button.onclick = () => { held = on; set(!on) }
  calm.addEventListener('change', () => set(!calm.matches && !held))
  new IntersectionObserver((all) => { seen = all.at(-1)!.isIntersecting; move(on && seen) }).observe(place)
  set(!calm.matches)
  return set
}

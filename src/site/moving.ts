import { openLoop } from 'stubworks/loop'
import { PAUSE, PLAY } from '../play/icons'

export const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Calls `draw` for every frame while it is told to go, with the seconds since the last one. */
export function film(draw: (now: number, dt: number) => void) {
  let on = false
  let last = 0
  const loop = openLoop((now) => {
    if (!on) return Infinity
    const dt = Math.max(0, now - last) / 1000
    last = now
    draw(now, dt)
  })
  return (go: boolean) => {
    if (go === on) return
    on = go
    last = performance.now()
    if (go) loop.wake()
  }
}

/** Tells whether what it observes is on the screen or that close to it, in screens, so that a large picture only takes memory then. */
export const nearby = (tell: (near: boolean) => void, close = 0.25) =>
  new IntersectionObserver((all) => tell(all.at(-1)!.isIntersecting), { rootMargin: `${close * 100}% 0px` })

/**
 * Make a button of a picture that moves, to pause and play it. `move` is told when to, which is never while it is out of sight.
 * As on a video, an icon in the middle of `spot` shows what a press did, and a play icon stays while it is paused. With reduced motion it starts so.
 * What this returns plays or pauses it too.
 */
export function moving(place: HTMLElement, what: string, move: (go: boolean) => void, spot = place) {
  const button = document.createElement('button')
  button.className = 'press'
  place.append(button)
  const mark = document.createElement('div')
  mark.className = 'mark'
  mark.ariaHidden = 'true'
  mark.innerHTML = PLAY + PAUSE
  spot.append(mark)
  const [play, pause] = mark.children
  let on = false
  /** Somebody has paused it, so only somebody plays it again. */
  let held = false
  let seen = false
  const set = (to: boolean) => {
    on = to
    held &&= !on
    button.ariaLabel = `${on ? 'Pause' : 'Play'} ${what}`
    place.classList.toggle('paused', !on)
    for (const old of mark.getAnimations({ subtree: true })) old.cancel()
    move(on && seen)
  }
  button.onclick = () => {
    held = on
    set(!on)
    const away = [{ opacity: 1, scale: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0, scale: calm.matches ? 1 : 0.35 }]
    if (on) play.animate(away, 700)
    else {
      pause.animate(away, 700)
      play.animate({ opacity: [0, 1] }, { delay: 650, duration: 250, fill: 'backwards' })
    }
  }
  calm.addEventListener('change', () => set(!calm.matches && !held))
  new IntersectionObserver((all) => { seen = all.at(-1)!.isIntersecting; move(on && seen) }).observe(place)
  set(!calm.matches)
  return set
}

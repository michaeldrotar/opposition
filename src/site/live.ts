import type { Sound } from '../audio/sound'
import { Bot, LEVELS } from '../core/bots'
import { Match, TICK } from '../core/sim'
import type { Rule } from '../core/weekly'
import { Gfx } from '../gfx/gfx'
import { Court } from '../play/court'

/** A match between two AIs, drawn as in the game but without its sounds. There is only one, which goes wherever it is asked for. */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const stage = document.createElement('div')
stage.setAttribute('role', 'img')
const view = document.createElement('canvas')
const over = document.createElement('canvas')
stage.append(view, over)
const button = document.createElement('button')
/** What Chaos has picked for this point. */
const twist = document.createElement('span')
/** This throws in a browser without WebGL 2. */
const gfx = new Gfx(view, over)
const court = new Court({} as Sound)
court.marker = false

let gone = () => {}
view.addEventListener('webglcontextlost', () => gone())

let custom = ''
let match: Match
let bots: Bot[] = []
/** Seconds to look at the result before the next match. */
let rest = 0
let on = false
let seen = false
let frame = 0
let last = 0
let acc = 0

const seed = () => Math.floor(Math.random() * 1e9)
function begin() {
  match = new Match(seed(), { custom })
  bots = [new Bot(LEVELS[5], 0, seed()), new Bot(LEVELS[5], 1, seed())]
  rest = 3
  court.clear()
  // It is under way before anybody sees it, so that there is something to see at once. Chaos starts with what it picks.
  for (let i = 0; i < (match.twist ? 0 : 6 / TICK); i++) {
    step()
    court.update(match, 1, TICK)
  }
}
function step() {
  if (match.winner !== null && (rest -= TICK) <= 0) return begin()
  match.step(bots[0].think(match), bots[1].think(match))
  court.hear(match, match.events.splice(0), true)
}
function draw(now: number, dt: number) {
  gfx.resize()
  gfx.free = { left: 0, top: 0, right: gfx.w, bottom: gfx.h }
  const k = match.winner !== null ? 1 : acc / TICK
  gfx.begin(now / 1000)
  court.update(match, k, dt)
  court.draw(gfx, match, k)
  const told = match.twist ? `This point: ${match.twist.name}` : ''
  if (twist.textContent !== told) twist.textContent = told
  gfx.end()
}
function play(now: number) {
  frame = requestAnimationFrame(play)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  for (acc += dt; acc >= TICK; acc -= TICK) step()
  draw(now, dt)
}
/** Play only what somebody can see. */
function turn() {
  cancelAnimationFrame(frame)
  button.textContent = on ? 'Pause match' : 'Play match'
  if (!on || !seen) return
  last = performance.now()
  frame = requestAnimationFrame(play)
}
button.onclick = () => { on = !on; turn() }
new IntersectionObserver((all) => { seen = all.at(-1)!.isIntersecting; turn() }).observe(stage)
new ResizeObserver(() => { if (stage.clientWidth && !(on && seen)) draw(performance.now(), 0) }).observe(stage)

/** Play by a rule in this place, until `stop`. `lost` is called if the browser takes the picture away. */
export function show(place: HTMLElement, rule: Rule, lost: () => void) {
  custom = rule.custom
  stage.setAttribute('aria-label', `Two AIs play a match of ${rule.name}`)
  place.append(stage, button, twist)
  gone = lost
  begin()
  on = !still
  turn()
}
export function stop() {
  on = false
  turn()
  stage.remove()
  button.remove()
  twist.remove()
}

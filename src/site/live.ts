import type { Sound } from '../audio/sound'
import { Bot, LEVELS } from '../core/bots'
import { Match, TICK } from '../core/sim'
import type { Rule } from '../core/weekly'
import { Gfx } from '../gfx/gfx'
import { Court } from '../play/court'

/** A match between two AIs, drawn as in the game but without its sounds and words, to go behind a text. There is only one, which goes wherever it is asked for. */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const stage = document.createElement('div')
stage.className = 'preview'
stage.ariaHidden = 'true'
const view = document.createElement('canvas')
stage.append(view)
/** This throws in a browser without WebGL 2. The words go to a canvas that nobody sees. */
const gfx = new Gfx(view, document.createElement('canvas'))
const court = new Court({} as Sound)
court.marker = false

let gone = () => {}
view.addEventListener('webglcontextlost', () => gone())

let custom = ''
let match: Match
let bots: Bot[] = []
/** Is told what Chaos picks for every point. */
let tell = (_: string) => {}
let told = ''
/** Seconds to look at the result before the next match. */
let rest = 0
let seen = true
let frame = 0
let last = 0
let acc = 0
let leaving = 0

const seed = () => Math.floor(Math.random() * 1e9)
function begin() {
  match = new Match(seed(), { custom })
  bots = [new Bot(LEVELS[5], 0, seed()), new Bot(LEVELS[5], 1, seed())]
  rest = 3
  court.clear()
  // It is under way before anybody sees it, so that there is something to see at once.
  for (let i = 0; i < 6 / TICK; i++) {
    step()
    court.update(match, 1, TICK)
  }
}
function step() {
  if (match.winner !== null && (rest -= TICK) <= 0) return begin()
  match.step(bots[0].think(match), bots[1].think(match))
  court.hear(match, match.events.splice(0), true)
}
/** As large as shows most of the court's height, and to the right, where there is less text. */
function frameIt() {
  gfx.resize()
  const s = Math.min(gfx.w / 2.24, gfx.h / 0.98)
  const [x, y] = [gfx.w - 1.14 * s, gfx.h / 2]
  gfx.free = { left: x - 1.14 * s - 12, right: x + 1.14 * s + 12, top: y - 0.66 * s - 12, bottom: y + 0.66 * s + 12 }
}
function draw(now: number, dt: number) {
  frameIt()
  const k = match.winner !== null ? 1 : acc / TICK
  gfx.begin(now / 1000)
  court.update(match, k, dt)
  court.draw(gfx, match, k)
  gfx.end()
  const name = match.twist?.name ?? ''
  if (name !== told) tell((told = name))
}
function play(now: number) {
  frame = requestAnimationFrame(play)
  // Only what somebody can see.
  const dt = seen ? Math.min(0.1, (now - last) / 1000) : 0
  last = now
  if (!dt) return
  for (acc += dt; acc >= TICK; acc -= TICK) step()
  draw(now, dt)
}
new IntersectionObserver((all) => { seen = all.at(-1)!.isIntersecting }).observe(stage)
new ResizeObserver(() => { if (still && stage.clientWidth) draw(performance.now(), 0) }).observe(stage)

/** Play by a rule behind what is in this place, until `hide`. `lost` is called if the browser takes the picture away. */
export function show(place: HTMLElement, rule: Rule, twist: (name: string) => void, lost: () => void) {
  end()
  custom = rule.custom
  tell = twist
  gone = lost
  place.prepend(stage)
  begin()
  last = performance.now()
  draw(last, 0)
  // It fades in from here.
  void stage.offsetWidth
  stage.classList.add('on')
  if (!still) frame = requestAnimationFrame(play)
}
/** It goes on while it fades out. */
export function hide() {
  stage.classList.remove('on')
  leaving = window.setTimeout(end, still ? 0 : 200)
}
function end() {
  clearTimeout(leaving)
  cancelAnimationFrame(frame)
  stage.classList.remove('on')
  stage.remove()
  told = ''
}

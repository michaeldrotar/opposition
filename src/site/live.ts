import type { Sound } from '../audio/sound'
import { Bot, LEVELS } from '../core/bots'
import { Match, TICK } from '../core/sim'
import type { Rule } from '../core/weekly'
import { Gfx } from '../gfx/gfx'
import { Court } from '../play/court'
import { calm, film, nearby } from './moving'

/** A match between two AIs, drawn as in the game but without its sounds. There is only one, which goes wherever it is asked for. */
const stage = document.createElement('div')
stage.className = 'preview'
stage.ariaHidden = 'true'
const view = document.createElement('canvas')
/** Behind a text, nobody sees this one. */
const words = document.createElement('canvas')
stage.append(view, words)
/** This throws in a browser without WebGL 2. */
const gfx = new Gfx(view, words)
const court = new Court(gfx, {} as Sound)
court.marker = false

/** Out of sight it is tiny, which is enough to have everything ready to draw. */
function size(near: boolean) {
  view.style.width = view.style.height = near ? '' : '64px'
  stage.style.visibility = near ? '' : 'hidden'
}

let gone = () => {}
view.addEventListener('webglcontextlost', () => gone())

let custom = ''
/** Show the whole court, instead of filling the place with it. */
let whole = false
/** Until somebody says so, it plays unless motion is reduced. */
let paused: boolean | null = null
const still = () => paused ?? calm.matches
let match: Match
let bots: Bot[] = []
/** Is told what Chaos picks for every point. */
let tell = (_: string) => {}
let told = ''
/** Seconds to look at the result before the next match. */
let rest = 0
let seen = true
let acc = 0
let leaving = 0

const seed = () => Math.floor(Math.random() * 1e9)
function begin() {
  match = new Match(seed(), { custom })
  bots = [new Bot(LEVELS[5], 0, seed()), new Bot(LEVELS[5], 1, seed())]
  rest = 3
  court.clear()
  // It is under way before anybody sees it, so that there is something to see at once.
  skip(6, match.terms.meteors ? 4 : 1)
}
/** Go on for so long, and until so many balls are in play. */
function skip(secs: number, balls = 1) {
  for (let i = 0; i < 20 / TICK && (i < secs / TICK || match.wait > 0 || match.balls.length < balls); i++) {
    step()
    court.update(match, 1, TICK)
  }
}
function step() {
  if (match.winner !== null && (rest -= TICK) <= 0) return begin()
  match.step(bots[0].think(match), bots[1].think(match))
  court.hear(match, match.events.splice(0), true)
}
/** From edge to edge. A tile has the shape of the court, give or take a pixel. */
function frameIt() {
  gfx.resize()
  if (whole) return void (gfx.free = { left: 0, top: 0, right: gfx.w, bottom: gfx.h })
  const s = Math.max(gfx.w / 2, gfx.h / 1.2)
  const [x, y] = [gfx.w / 2, gfx.h / 2]
  gfx.free = { left: x - 1.14 * s - 12, right: x + 1.14 * s + 12, top: y - 0.66 * s - 12, bottom: y + 0.66 * s + 12 }
}
function draw(now: number, dt: number) {
  frameIt()
  const k = match.winner !== null ? 1 : acc / TICK
  gfx.begin(now / 1000)
  court.update(match, k, dt)
  court.draw(match, k)
  gfx.end()
  const name = match.twist?.name ?? ''
  if (name !== told) tell((told = name))
}
const play = film((now, secs) => {
  const dt = Math.min(0.1, secs)
  for (acc += dt; acc >= TICK; acc -= TICK) step()
  draw(now, dt)
})
/** Only what somebody can see. */
const go = () => play(stage.isConnected && seen && !still())
calm.addEventListener('change', go)
new IntersectionObserver((all) => { seen = all.at(-1)!.isIntersecting; go() }).observe(stage)
/** It can come later than other pictures, because there is a still one behind it. */
const sight = nearby((near) => {
  size(near)
  draw(performance.now(), 0)
}, 0.1)
new ResizeObserver(() => { if (still() && stage.clientWidth) draw(performance.now(), 0) }).observe(stage)

/** Play by a rule behind what is in this place, until what this returns is called or another place takes the match. `lost` is called if the browser takes the picture away. */
export function show(place: HTMLElement, rule: Pick<Rule, 'custom'>, twist: (name: string) => void, lost: () => void, all = false) {
  end()
  custom = rule.custom
  whole = all
  paused = null
  tell = twist
  gone = lost
  place.prepend(stage)
  size(false)
  sight.observe(stage)
  begin()
  draw(performance.now(), 0)
  // It fades in from here.
  void stage.offsetWidth
  stage.classList.add('on')
  go()
  return () => { if (stage.parentElement === place) hide() }
}
/** Go on by other rules at once. */
export function change(rules: string) {
  match.adjust((custom = rules))
  if (!still()) return
  // Long enough for it to show.
  skip(1)
  draw(performance.now(), 0)
}
export const pause = (is: boolean) => { paused = is; go() }
/** It goes on while it fades out. */
function hide() {
  stage.classList.remove('on')
  leaving = window.setTimeout(end, calm.matches ? 0 : 200)
}
function end() {
  clearTimeout(leaving)
  stage.classList.remove('on')
  sight.disconnect()
  if (stage.isConnected) {
    size(false)
    gfx.resize()
  }
  stage.remove()
  go()
  told = ''
}

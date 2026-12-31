import { giftOf } from '../art'
import { COSMETICS, daysTo, lastDay, type Event } from '../core/holidays'
import { followHolidays, holidaysOn, now, PATIENCE } from '../net/holidays'
import { moving } from './moving'
import type { Scene } from './scenes'
import './scenes/valentines.css'
import './scenes/thanksgiving.css'
import './scenes/easter.css'
import './scenes/first-snow.css'
import { arched } from './scenes/st-patricks.words'

/** While a holiday is on, the first screen celebrates it. */
const hero = document.getElementById('hero')!

const play = ({ id, name }: Event) => `<a class="play" href="/play?holiday=${id}">Play ${name}</a>`
const until = (event: Event) => `<p class="until">Until ${lastDay(event)} · ${daysTo(event.ends, now())} left</p>`
const hail = ({ greeting }: Event) => `<p class="hail">${greeting}</p>`
const twist = ({ about }: Event) => `<p class="twist">${about}</p>`
const win = ({ cosmetic }: Event) => `<p class="win">${giftOf(cosmetic)}<span>Finish one match, win or lose, and keep the <b>${COSMETICS[cosmetic].name.toLowerCase()}</b>. ${COSMETICS[cosmetic].about}</span></p>`
const act = (event: Event) => `<div class="act">${play(event)}${until(event)}</div>`

/** The words of each, in its own order. Any other holiday has them like the first. */
const bills: Record<string, (event: Event) => string> = {
  halloween: (e) => `${hail(e)}<h2>${e.name}</h2>${twist(e)}${win(e)}${play(e)}${until(e)}`,
  christmas: (e) => `<div class="field"></div><div class="lights"></div><div class="words"><div>${hail(e)}<h2>${e.name}</h2></div><div class="say">${twist(e)}${win(e)}${act(e)}</div></div>`,
  'new-year': (e) => `<div class="year"></div><div class="words"><div class="sign"><p class="hail">${e.greeting} ${e.day.slice(0, 4)}</p><h2>${e.name}</h2></div><div class="about">${twist(e)}${win(e)}</div>${act(e)}</div>`,
  thanksgiving: (e) => `<div class="title"><h2><span class="hidden">${e.greeting}. ${e.name}</span><svg viewBox="0 0 1000 356" aria-hidden="true"><path id="inner" d="M-100 396A1160 1160 0 0 1 1100 396" fill="none"/><path id="outer" d="M-100 230A1080 1080 0 0 1 1100 230" fill="none"/><text class="greet"><textPath href="#outer" startOffset="50%">${e.greeting}</textPath></text><text><textPath href="#inner" startOffset="50%">${e.name}</textPath></text></svg></h2></div><div class="words">${twist(e)}${act(e)}${win(e)}</div>`,
  perseids: (e) => `<div class="sign">${hail(e)}<h2>${e.name}</h2></div><div class="words">${twist(e)}${win(e)}${act(e)}</div>`,
  valentines: (e) => `<div class="words">${hail(e)}<h2>Double <span>star</span></h2>${twist(e)}${win(e)}${act(e)}</div><div class="dance"></div>`,
  easter: (e) => `<div class="hole"></div><div class="words">${hail(e)}<h2 aria-label="${e.name}">Starl<i>ı</i>ngs</h2>${twist(e)}${win(e)}${act(e)}</div>`,
  'st-patricks': (e) => `<div class="sign"><h2>${arched(e.name)}</h2>${hail(e)}</div><div class="lake">${twist(e)}${win(e)}${act(e)}</div>`,
}

/** Another holiday that is on. */
function also(celebrated: Event) {
  const other = holidaysOn().find(({ id }) => id !== celebrated.id)
  return other ? `<a class="also" href="/play?holiday=${other.id}" style="--c:${other.color}">Also on: <b>${other.name}</b>, until ${lastDay(other)}</a>` : ''
}

/** The first screen as it begins, for the next visit while the same holidays are on. index.html puts it in place before anything is painted. */
const KEPT = 'opposition-feast'
function keep(feast: HTMLElement, canvas: HTMLCanvasElement) {
  if (new URLSearchParams(location.search).has('on')) return
  const copy = feast.cloneNode(true) as HTMLElement
  const { width, height } = feast.getBoundingClientRect()
  const small = Object.assign(document.createElement('canvas'), { width, height })
  small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
  copy.style.animation = 'none'
  copy.style.background = `url(${small.toDataURL('image/jpeg', 0.6)}) center / cover`
  // By then there is less time left.
  copy.querySelector<HTMLElement>('.until')!.style.visibility = 'hidden'
  try { localStorage.setItem(KEPT, JSON.stringify({ key: holidaysOn().map(({ id, day }) => `${id} ${day}`).join(), html: copy.outerHTML })) } catch { /* A private window forgets. */ }
}

/** The scenes with files of their own. Only the one that is on is loaded. */
const own: Record<string, () => Promise<Scene>> = {
  christmas: async () => (await import('./scenes/first-snow')).firstSnow,
  valentines: async () => (await import('./scenes/valentines')).valentines,
  'st-patricks': async () => (await import('./scenes/st-patricks')).moonbow,
  easter: async () => (await import('./scenes/easter')).easter,
  thanksgiving: async () => (await import('./scenes/thanksgiving')).thanksgiving,
}

let shown = ''
let stop = () => {}
async function celebrate(event: Event) {
  const mine = shown
  hero.classList.add('party')
  hero.style.setProperty('--top', `${hero.offsetTop}px`)
  const feast = document.createElement('div')
  feast.className = `feast moving ${event.id}`
  feast.style.setProperty('--c', event.color)
  feast.innerHTML = `<canvas aria-hidden="true"></canvas>
    <div class="game"><h1>Parallax Duel</h1><p>A paddle duel with a friend, anybody online or an AI. Free in your browser.</p><a href="/play">Play the usual game</a></div>
    <div class="bill">${(bills[event.id] ?? bills.halloween)(event)}</div>
    <div class="foot">${also(event)}</div>`
  const scenes = Promise.all([import('./scenes'), own[event.id]?.()])
  const early = hero.querySelector<HTMLElement>('.feast')
  if (early) {
    feast.style.animation = 'none'
    feast.style.background = early.style.background
    early.replaceWith(feast)
  } else {
    // The words come with their picture, unless that takes long.
    await Promise.race([scenes, new Promise((done) => setTimeout(done, PATIENCE - performance.now()))])
    if (shown !== mine) return
    hero.append(feast)
  }
  const [{ draw }, picture] = await scenes
  if (!feast.isConnected) return
  const canvas = feast.querySelector('canvas')!
  const scene = draw(feast, canvas, event, picture)
  stop = scene.stop
  await document.fonts.ready
  if (!feast.isConnected) return
  keep(feast, canvas)
  feast.style.background = ''
  moving(feast, 'scene', scene.play, feast.querySelector<HTMLElement>('.year, .dance, .field, .st-patricks .sign') ?? feast)
}
function update() {
  const [event] = holidaysOn()
  const old = shown
  shown = event ? `${event.id} ${event.day}` : ''
  if (event && old === shown) {
    // Only what the words say about the time can be different.
    const feast = hero.querySelector('.feast')
    if (!feast) return
    feast.querySelector('.until')!.outerHTML = until(event)
    feast.querySelector('.foot')!.innerHTML = also(event)
    return
  }
  // Whoever has scrolled on stays where they are.
  const mark = hero.nextElementSibling!
  const root = document.documentElement
  const top = mark.getBoundingClientRect().top
  root.style.overflowAnchor = 'none'
  stop()
  stop = () => {}
  hero.classList.remove('wait')
  if (!event || old) hero.querySelector('.feast')?.remove()
  if (event) void celebrate(event)
  else hero.classList.remove('party')
  if (scrollY && top < innerHeight / 2) scrollBy({ top: mark.getBoundingClientRect().top - top, behavior: 'instant' })
  root.style.overflowAnchor = ''
}
void followHolidays(update)

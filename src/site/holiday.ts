import { giftOf } from '../art'
import { COSMETICS, daysTo, firstDay, lastDay, type Event } from '../core/holidays'
import { followHolidays, holidaysOn, holidaySoon, now } from '../net/holidays'
import { moving } from './moving'
import './scenes/valentines.css'
import './scenes/thanksgiving.css'
import './scenes/easter.css'

/** While a holiday is on, the first screen celebrates it. Before that, one line on the usual one says when it starts. */
const hero = document.getElementById('hero')!
const usual = hero.querySelector<HTMLElement>('.in')!

const play = ({ id, name }: Event) => `<a class="play" href="/play?holiday=${id}">Play ${name}</a>`
const until = (event: Event) => `<p class="until">Until ${lastDay(event)} · ${daysTo(event.ends, now())} left</p>`
const hail = ({ greeting }: Event) => `<p class="hail">${greeting}</p>`
const twist = ({ about }: Event) => `<p class="twist">${about}</p>`
const win = ({ cosmetic }: Event) => `<p class="win">${giftOf(cosmetic)}<span>Finish one match, win or lose, and keep the <b>${COSMETICS[cosmetic].name.toLowerCase()}</b>. ${COSMETICS[cosmetic].about}</span></p>`
const act = (event: Event) => `<div class="act">${play(event)}${until(event)}</div>`

/** The ground of First snow: the edge that the name stands in, and the track of a ball. */
const SNOW = `<svg class="drift" viewBox="0 0 1440 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22C120 4 260 6 400 20S640 36 800 20S1080 2 1220 14S1380 26 1440 16V40H0Z" fill="#fff"/></svg><svg class="track" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true"><path d="M-20 34C260 60 420 240 700 262S1200 130 1460 20"/></svg>`
/** The words of each, in its own order. Any other holiday has them like the first. */
const bills: Record<string, (event: Event) => string> = {
  halloween: (e) => `${hail(e)}<h2>${e.name}</h2>${twist(e)}${win(e)}${play(e)}${until(e)}`,
  christmas: (e) => `<div class="sign">${hail(e)}<h2>${e.name}</h2></div><div class="ground">${SNOW}${twist(e)}${win(e)}${act(e)}</div>`,
  'new-year': (e) => `<div class="year"></div><div class="words"><div class="sign"><p class="hail">${e.greeting} ${e.day.slice(0, 4)}</p><h2>${e.name}</h2></div><div class="about">${twist(e)}${win(e)}</div>${act(e)}</div>`,
  thanksgiving: (e) => `<div class="sign"><h2><span class="hidden">${e.greeting}. ${e.name}</span><svg viewBox="0 0 1000 356" aria-hidden="true"><path id="inner" d="M-100 396A1160 1160 0 0 1 1100 396" fill="none"/><path id="outer" d="M-100 230A1080 1080 0 0 1 1100 230" fill="none"/><text class="greet"><textPath href="#outer" startOffset="50%">${e.greeting}</textPath></text><text><textPath href="#inner" startOffset="50%">${e.name}</textPath></text></svg></h2></div><div class="words">${twist(e)}${act(e)}${win(e)}</div>`,
  perseids: (e) => `<div class="sign">${hail(e)}<h2>${e.name}</h2></div><div class="words">${twist(e)}${win(e)}${act(e)}</div>`,
  valentines: (e) => `<div class="words">${hail(e)}<h2>Double <span>star</span></h2>${twist(e)}${win(e)}${act(e)}</div><div class="dance"></div>`,
  easter: (e) => `<div class="hole"></div><div class="words">${hail(e)}<h2 aria-label="${e.name}">Starl<i>ı</i>ngs</h2>${twist(e)}${win(e)}${act(e)}</div>`,
}

/** Another holiday that is on, or the one that starts next. */
function next(celebrated?: Event) {
  const other = holidaysOn().find((event) => event.id !== celebrated?.id)
  const soon = holidaySoon()
  if (other) return `<a class="next" href="/play?holiday=${other.id}" style="--c:${other.color}">Also on: <b>${other.name}</b>, until ${lastDay(other)}</a>`
  if (soon) return `<p class="next" style="--c:${soon.color}">Coming up${soon.name === soon.season ? '' : ` for ${soon.season}`}: <b>${soon.name}</b>, in ${daysTo(soon.starts, now())}<span>, on ${firstDay(soon)}</span></p>`
  return ''
}

let shown = ''
let stop = () => {}
async function celebrate(event: Event) {
  hero.classList.add('party')
  hero.style.setProperty('--top', `${hero.offsetTop}px`)
  const feast = document.createElement('div')
  feast.className = `feast moving ${event.id}`
  feast.style.setProperty('--c', event.color)
  feast.innerHTML = `<canvas aria-hidden="true"></canvas>
    <div class="game"><h1>Opposition</h1><p>A paddle duel with a friend, anybody online or an AI. Free in your browser.</p><a href="/play">Play the usual game</a></div>
    <div class="bill">${(bills[event.id] ?? bills.halloween)(event)}</div>
    <div class="foot">${next(event)}</div>`
  hero.append(feast)
  const { draw } = await import('./scenes')
  if (!feast.isConnected) return
  const scene = draw(feast, feast.querySelector('canvas')!, event)
  stop = scene.stop
  moving(feast, 'scene', scene.play, feast.querySelector<HTMLElement>('.year, .dance') ?? feast)
}
function update() {
  const [event] = holidaysOn()
  const old = shown
  if (event && shown === (shown = `${event.id} ${event.day}`)) {
    // Only what the words say about the time can be different.
    hero.querySelector('.until')!.outerHTML = until(event)
    hero.querySelector('.feast .foot')!.innerHTML = next(event)
    return
  }
  if (!event && old === (shown = next())) return
  // Whoever has scrolled on stays where they are.
  const mark = hero.nextElementSibling!
  const root = document.documentElement
  const top = mark.getBoundingClientRect().top
  root.style.overflowAnchor = 'none'
  stop()
  stop = () => {}
  hero.querySelectorAll('.feast, .in .next').forEach((old) => old.remove())
  if (event) void celebrate(event)
  else {
    hero.classList.remove('party')
    usual.querySelector('.cta')!.insertAdjacentHTML('beforeend', next())
  }
  if (scrollY && top < innerHeight / 2) scrollBy({ top: mark.getBoundingClientRect().top - top, behavior: 'instant' })
  root.style.overflowAnchor = ''
}
void followHolidays(update)

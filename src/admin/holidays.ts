import { closest, HOLIDAYS, titleOf, type Event } from '../core/holidays'
import { scheduleFrom } from '../net/holidays'
import { ACCOUNT_PAGE } from '../net/studio'

/** The page for admins that shows every holiday before it is on. Its links and previews are the site’s own pages with `?on=`. */
const $ = (id: string) => document.getElementById(id)!
const YEAR = 365 * 86_400_000

const whole = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' })
const short = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const dates = (event: Event) => `<time datetime="${event.day}">${whole.format(Date.parse(event.day))}</time><small>Shown ${short.formatRange(event.starts, event.ends - 1)}</small>`

/** `dev` keeps an admin’s visits and matches out of the counts. */
function preview(title: string, text: string, [{ day }, also]: Event[], shown: Event[]) {
  const to = (page: string, more = '') => `${page}?${more}on=${day}${also ? `&also=${also.id}` : ''}&dev`
  return `<li>
    <h2>${title}</h2>
    ${text}
    <iframe src="${to('/')}" title="Homepage, ${title}" loading="lazy" scrolling="no"></iframe>
    <p class="row"><a href="${to('/')}" aria-label="Homepage, ${title}">Homepage</a><a href="${to('/play')}" aria-label="Game modes, ${title}">Game modes</a>${shown.map((one) => `<a href="${to('/play', `holiday=${one.id}&`)}">Play ${one.name}</a>`).join('')}</p>
  </li>`
}

async function list() {
  const now = Date.now()
  const events = [...await scheduleFrom(now), ...await scheduleFrom(now + YEAR)].filter(({ id, day }, i, all) => all.findIndex((one) => one.id === id && one.day === day) === i)
  const next = (id: string) => events.filter((event) => event.id === id).slice(0, 2)
  const pair = closest(events)
  // The one that comes first on that day started last.
  const both = pair && (Math.min(pair[1].starts, Date.parse(`${pair[0].day}T12:00Z`)) > pair[0].starts ? pair.toReversed() : pair)
  $('state').textContent = ''
  $('holidays').innerHTML = HOLIDAYS.map((holiday) => ({ holiday, dated: next(holiday.id) })).filter(({ dated }) => dated.length).sort((a, b) => a.dated[0].starts - b.dated[0].starts)
    .map(({ holiday, dated }) => preview(titleOf(holiday), dated.map((event) => `<p>${dates(event)}</p>`).join(''), dated.slice(0, 1), dated.slice(0, 1))).join('')
    + (pair && both ? preview('Two at once', `<p>${both[0].name} started last, so it comes first. ${both[1].name} is on too.</p>`, pair, both) : '')
  for (const frame of document.querySelectorAll('iframe')) frame.onload = () => {
    const page = frame.contentDocument!
    // Its links open the page itself, and only the first screen is here to be used.
    page.head.insertAdjacentHTML('beforeend', '<base target="_top">')
    for (const part of page.querySelectorAll<HTMLElement>('main > :not(#hero), footer')) part.inert = true
  }
}

$('schedule').setAttribute('href', new URL('/admin/holidays', ACCOUNT_PAGE).href)
list().catch(() => { $('state').textContent = 'The schedule can’t be reached, so there are no holidays in the game either.' })

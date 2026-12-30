import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces'
import { changesOf, customOf } from '../core/custom'
import { CHALLENGES, playable, type Rule, type Week } from '../core/weekly'
import { account, followAccount } from '../net/account'
import { earlierWeeks, editWeek } from '../net/lobby'
import { away, datesOf, dayOf, firstBegan, followWeeks, pastWeeks, thisWeek } from '../net/weeks'
import { intro, press, rulesForm, slide } from '../play/rules'
import { fit, icons, nameIcons } from '../play/tags'
import { moving } from '../site/moving'

/** The page for admins that changes what a week is, with the form that the game has for the rules. The database checks that whoever saves is one. */
const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T
const court = $('court')

const weeks = () => { const now = thisWeek(); return [...(now ? [now] : []), ...pastWeeks()] }
const titleOf = (week: Week) => `${week === thisWeek() ? 'This week, ' : ''}${datesOf(week)}`
const item = (week: Week, title: string, heading: string, more = '') => `<li>
    <time datetime="${dayOf(week)}">${title}</time>
    <${heading}>${week.name}</${heading}>
    <p>${week.about}</p>
    ${icons(changesOf(week.custom), dayOf(week)) || '<p class="plain">The standard game</p>'}${more}
  </li>`
function list() {
  $('state').textContent = away ? 'The database can’t be reached.' : weeks().length ? '' : 'Loading…'
  $('weeks').innerHTML = weeks().map((week) => item(week, titleOf(week), 'h2', `
    <p class="row"><a class="button" href="#${dayOf(week)}" aria-label="Edit ${week.name}">Edit</a><a href="/play?weekly${week === thisWeek() ? '' : `=${dayOf(week)}`}" aria-label="Play ${week.name}">Play</a></p>`)).join('')
  fit($('weeks'))
}

/** The weeks that can’t be played any more, the newest first, as far back as they have been loaded. */
let older: Week[] = []
/** They all began before this. */
let end = 0
let more = true
let missed = false
let asking = false
const datedOf = (week: Week) => `${datesOf(week)}, ${new Date(week.began + 6 * 86_400_000).getUTCFullYear()}`
function listOlder() {
  $('earlier').hidden = !older.length && !missed
  $('older').innerHTML = older.map((week) => item(week, datedOf(week), 'h3')).join('')
  fit($('older'))
  $('missed').textContent = missed ? 'The earlier weeks can’t be loaded right now.' : ''
  $('more').hidden = !more
  $('more').textContent = missed ? 'Try again' : 'Show more'
  $('further').hidden = !more || !older.length
  if (older.length) $('further').textContent = `Add the weeks before ${new Date(older.at(-1)!.began).toLocaleDateString('en-US', { timeZone: 'UTC', dateStyle: 'medium' })}`
  const from = $('from').value
  $('from').innerHTML = `<option value="">What it is now</option>
    <optgroup label="Challenges">${CHALLENGES.map(({ name }) => `<option>${name}</option>`).join('')}</optgroup>
    ${older.length ? `<optgroup label="Earlier weeks">${older.map((week) => `<option value="${week.began}">${week.name}, ${datedOf(week)}</option>`).join('')}</optgroup>` : ''}`
  $('from').value = from
  if ($<HTMLSelectElement>('from').selectedIndex < 0) $('from').value = ''
}
/** Load the next ones. */
async function dig() {
  if (asking) return
  asking = true
  if (end !== (end = firstBegan())) [older, more] = [[], true]
  try {
    const found = await earlierWeeks(older.at(-1)?.began ?? end)
    older.push(...found.weeks.map(playable))
    more = found.more
    missed = false
  } catch { missed = true }
  asking = false
  listOlder()
}
/** Load the first ones, once it is known who asks, and again when another week joins them. */
let known = false
const follow = () => { if (known && account !== 'wait' && (missed || end !== firstBegan())) void dig() }

/** The week that is being changed, and its rules so far. */
let week: Week | undefined
let rules = ''

let live: typeof import('../site/live') | null = null
let going = false
moving(court, 'match', (go) => live?.pause(!(going = go)))
/** Without WebGL 2 there is only the form. */
const alone = () => { live = null; court.hidden = true }
async function watch() {
  try {
    const player = await import('../site/live')
    if (!week || court.hidden) return
    player.show(court, { custom: customOf(rules) }, () => {}, alone, true)
    player.pause(!going)
    live = player
  } catch { alone() }
}

/** Fill in the rules, with the focus where it was. */
function paint() {
  const at = (document.activeElement as HTMLElement | null)?.dataset.do
  $('rules').innerHTML = intro('The match you see plays by these rules.', 'reset:', 'Reset all', !!rules) + rulesForm(rules)
  if (at) $('rules').querySelector<HTMLElement>(`[data-do="${at}"]`)?.focus({ preventScroll: true })
}
function adopt(next: string) {
  rules = next
  paint()
  live?.change(customOf(rules))
}
function fill({ name, about, tall = '', custom }: Rule) {
  for (const [id, value] of Object.entries({ name, about, tall })) $(id).value = value
  adopt(custom)
}

/** The address says which week is being changed, so the browser’s way back leads to the list. */
function turn() {
  const day = location.hash.slice(1)
  const next = weeks().find((one) => dayOf(one) === day)
  if (next && week && dayOf(next) === dayOf(week)) return
  const last = week
  week = next
  $('list').hidden = !!week
  $('editor').hidden = !week
  if (week) {
    $('which').textContent = titleOf(week)
    $('from').value = $('wrong').textContent = ''
    fill(week)
    scrollTo(0, 0)
    $('which').focus()
    void watch()
  } else if (last) {
    fit($('list'))
    $('weeks').querySelector<HTMLElement>(`[href="#${dayOf(last)}"]`)?.focus()
  }
}

$('from').addEventListener('change', () => {
  const from = $('from').value
  fill(CHALLENGES.find(({ name }) => name === from) ?? older.find(({ began }) => String(began) === from) ?? week!)
})
$('more').addEventListener('click', async () => {
  const had = older.length
  await dig()
  // The first of the new ones is where the button was.
  const next = $('older').querySelectorAll('h3')[had]
  if (next) { next.tabIndex = -1; next.focus({ preventScroll: true }) }
})
$('further').addEventListener('click', async () => {
  await dig()
  if ($('further').hidden) $('from').focus()
})
$('rules').addEventListener('click', ({ target }) => {
  const act = (target as Element).closest('button')?.dataset.do
  if (act) adopt(press(act, rules))
})
$('rules').addEventListener('input', ({ target }) => {
  rules = slide(target as HTMLInputElement, rules)
  live?.change(customOf(rules))
})
$('week').addEventListener('submit', async (e) => {
  e.preventDefault()
  $('wrong').textContent = ''
  const [name, about, tall] = ['name', 'about', 'tall'].map((id) => $(id).value.trim())
  try {
    await editWeek({ began: week!.began, name, about, ...(tall && { tall }), custom: customOf(rules) })
    location.hash = ''
  } catch {
    $('wrong').textContent = 'This wasn’t saved. Check that you’re online and still signed in as an admin, and try again.'
  }
})

nameIcons($('list'), 'li')
new ResizeObserver(() => fit($('list'))).observe($('list'))
addEventListener('hashchange', turn)
void followAccount(follow).then(() => { known = true; follow() })
void followWeeks(() => { list(); turn(); follow() })
list()
listOlder()
turn()

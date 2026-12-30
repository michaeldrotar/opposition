import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces'
import { changesOf, customOf } from '../core/custom'
import { CHALLENGES, type Rule, type Week } from '../core/weekly'
import { followAccount } from '../net/account'
import { editWeek } from '../net/lobby'
import { away, datesOf, dayOf, followWeeks, pastWeeks, thisWeek } from '../net/weeks'
import { intro, press, rulesForm, slide } from '../play/rules'
import { fit, folding, icons } from '../play/tags'
import { moving } from '../site/moving'

/** The page for admins that changes what a week is, with the form that the game has for the rules. The database checks that whoever saves is one. */
const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T
const court = $('court')

const weeks = () => { const now = thisWeek(); return [...(now ? [now] : []), ...pastWeeks()] }
const titleOf = (week: Week) => `${week === thisWeek() ? 'This week, ' : ''}${datesOf(week)}`
function list() {
  $('state').textContent = away ? 'The database can’t be reached.' : weeks().length ? '' : 'Loading…'
  $('weeks').innerHTML = weeks().map((week) => `<li>
    <time datetime="${dayOf(week)}">${titleOf(week)}</time>
    <h2>${week.name}</h2>
    <p>${week.about}</p>
    ${icons(changesOf(week.custom), dayOf(week)) || '<p class="plain">The standard game</p>'}
    <p class="row"><a class="button" href="#${dayOf(week)}" aria-label="Edit ${week.name}">Edit</a><a href="/play?weekly${week === thisWeek() ? '' : `=${dayOf(week)}`}" aria-label="Play ${week.name}">Play</a></p>
  </li>`).join('')
  fit($('weeks'))
  details.mark()
}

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
    fit($('weeks'))
    $('weeks').querySelector<HTMLElement>(`[href="#${dayOf(last)}"]`)?.focus()
  }
}

$('from').innerHTML = `<option value="">What it is now</option>${CHALLENGES.map(({ name }) => `<option>${name}</option>`).join('')}`
$('from').addEventListener('change', () => fill(CHALLENGES.find(({ name }) => name === $('from').value) ?? week!))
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

const details = folding($('weeks'), '#weeks > li')
new ResizeObserver(() => fit($('weeks'))).observe($('weeks'))
addEventListener('hashchange', turn)
void followAccount(() => {})
void followWeeks(() => { list(); turn() })
list()
turn()

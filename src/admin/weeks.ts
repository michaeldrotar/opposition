import { ANOMALIES, type Anomaly } from '../core/anomalies'
import { BASICS, choicesOf, customOf, describe, moot, OPTIONS, partOf, readOptions } from '../core/custom'
import { CHALLENGES, type Rule, type Week } from '../core/weekly'
import { followAccount } from '../net/account'
import { editWeek } from '../net/lobby'
import { away, datesOf, dayOf, followWeeks, pastWeeks, thisWeek, weekOf } from '../net/weeks'

/** The page for admins that changes what a week is. The database checks that whoever saves is one. */
const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T
const editor = $<HTMLDialogElement>('editor')
const form = editor.querySelector('form')!

function list() {
  const now = thisWeek()
  const weeks = [...(now ? [now] : []), ...pastWeeks()]
  $('state').textContent = away ? 'The database can’t be reached.' : weeks.length ? '' : 'Loading…'
  $('weeks').innerHTML = weeks.map((week) => `<li>
    <time datetime="${dayOf(week)}">${week === now ? 'This week, ' : ''}${datesOf(week)}</time>
    <h2>${week.name}</h2>
    <p>${week.about}</p>
    <p class="rules">${describe(week.custom).join(', ') || 'The standard game'}</p>
    <p class="row"><button data-week="${week.began}" aria-label="Edit ${dayOf(week)}">Edit</button><a href="/play?weekly${week === now ? '' : `=${dayOf(week)}`}">Play</a></p>
  </li>`).join('')
}

$('from').innerHTML = `<option value="">What it is now</option>${CHALLENGES.map(({ name }) => `<option>${name}</option>`).join('')}`
$('basics').insertAdjacentHTML('beforeend', BASICS.map((key) => `<label>${OPTIONS[key].label}<select name="${key}">${choicesOf(key).map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select></label>`).join(''))
$('anomalies').insertAdjacentHTML('beforeend', Object.values<Anomaly>(ANOMALIES).map((anomaly) => {
  const [key, value] = partOf(anomaly)
  return `<label><input type="checkbox" name="${key}" value="${value}"><span>${anomaly.name}<small>${anomaly.about}</small></span></label>`
}).join(''))

let week: Week
const rules = () => customOf([...new FormData(form)].map(([key, value]) => `${key}:${value}`).join(', '))
function follow() {
  const idle = moot(readOptions(rules()))
  for (const box of form.querySelectorAll<HTMLInputElement>('[type=checkbox]')) box.disabled = idle.some((key) => key === box.name)
  $<HTMLAnchorElement>('try').href = `/play?custom=${encodeURIComponent(rules())}`
}
function fill({ name, about, tall = '', custom }: Rule) {
  Object.assign($('name'), { value: name })
  Object.assign($('about'), { value: about })
  Object.assign($('tall'), { value: tall })
  const options: Record<string, string> = readOptions(custom)
  for (const field of form.querySelectorAll<HTMLInputElement>('[name]')) {
    if (field.type === 'checkbox') field.checked = options[field.name] === field.value
    else field.value = options[field.name]
  }
  follow()
}

$('weeks').addEventListener('click', ({ target }) => {
  const found = weekOf(Number((target as HTMLElement).dataset.week))
  if (!found) return
  week = found
  $('which').textContent = `${week === thisWeek() ? 'This week, ' : ''}${datesOf(week)}`
  $('from').value = $('wrong').textContent = ''
  fill(week)
  editor.showModal()
})
$('from').addEventListener('change', () => fill(CHALLENGES.find(({ name }) => name === $('from').value) ?? week))
form.addEventListener('change', follow)
$('cancel').addEventListener('click', () => editor.close())
form.addEventListener('submit', async (e) => {
  e.preventDefault()
  $('wrong').textContent = ''
  const [name, about, tall] = ['name', 'about', 'tall'].map((id) => $(id).value.trim())
  try {
    await editWeek({ began: week.began, name, about, ...(tall && { tall }), custom: rules() })
    editor.close()
    $('weeks').querySelector<HTMLElement>(`[data-week="${week.began}"]`)?.focus()
  } catch {
    $('wrong').textContent = 'This wasn’t saved. Check that you’re online and still signed in as an admin, and try again.'
  }
})

void followAccount(() => {})
void followWeeks(list)
list()

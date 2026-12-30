import { BASICS, choicesOf, customOf, moot, OPTIONS, partOf, readOptions, writeOptions, type Option } from '../core/custom'
import { ANOMALIES, type Anomaly } from '../core/anomalies'
import { about } from './weekly'
import './rules.css'

/** The screen that sets the rules of a custom game. It turns one text, such as `points:9, stars:twin`, into the next. */

const icon = (inside: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`
const off = (is: boolean) => (is ? ' aria-disabled="true"' : '')
const changed = (is: boolean) => (is ? ' data-changed' : '')
const labelOf = (key: Option) => `${icon(OPTIONS[key].draw)}${OPTIONS[key].label}`

const placeOf = (key: Option, value: string) => choicesOf(key).findIndex(([v]) => v === value)
/** The number that is chosen, and whether that is the default. */
const worth = (word: string, normal: boolean) => `${word}${normal ? ' <small>Default</small>' : ''}`
function slider(key: Option, value: string) {
  const choices = choicesOf(key)
  const most = choices.length - 1
  const at = placeOf(key, value)
  const [, word] = choices[at]
  return `
      <div class="option slide"${changed(value !== 'normal')} style="--at:${at / most};--usual:${placeOf(key, 'normal') / most}">
        <label for="set-${key}">${labelOf(key)}</label><b aria-hidden="true">${worth(word, value === 'normal')}</b>
        <input type="range" id="set-${key}" data-do="slide-${key}" min="0" max="${most}" value="${at}" aria-valuetext="${word}"><i aria-hidden="true">Default</i>
      </div>`
}
/** Every choice side by side. To `set` the rules, the default says so, chosen or not. To say what games to `want`, none has to be chosen. */
export const row = (key: Option, value: string | undefined, does: 'set' | 'want' = 'set') => `
      <div class="option" role="group" aria-labelledby="of-${key}"${changed(value !== (does === 'set' ? 'normal' : undefined))}><span id="of-${key}">${labelOf(key)}</span>
        <div class="pick${choicesOf(key).length > 7 ? ' many' : ''}">${choicesOf(key).map(([v, word]) => `<button data-do="${does}:${key}:${v}" aria-pressed="${v === value}">${word}${does === 'set' && v === 'normal' ? '<small>Default</small>' : ''}</button>`).join('')}</div>
      </div>`
export const tile = (does: string, on: boolean, idle: boolean, drawing: string, name: string, text: string) =>
  `<button data-do="${does}" aria-pressed="${on}"${off(idle)}>${icon(drawing)}<b>${name}</b>${text && `<small>${text}</small>`}</button>`

/** What a screen of rules is for, and a way to undo all that was chosen. */
export const intro = (text: string, does: string, name: string, any: boolean) => `<div class="title"><p>${text}</p><button data-do="${does}" class="link"${off(!any)}>${name}</button></div>`
/** One of the two parts of the screen, which the filter has too. `more` goes beside its title. */
export const part = (id: 'rules' | 'anomalies', inside: string, more = '') => `
      <div class="part${id === 'rules' ? '' : ' strange'}" role="group" aria-labelledby="of-${id}">
        <div class="title"><h3 id="of-${id}">${id === 'rules' ? 'Game rules' : 'Anomalies'}</h3>${more}</div>
        ${id === 'rules' ? inside : `<div class="tiles">${inside}</div>`}
      </div>`
/** The rules of the game, and then the anomalies. */
export function rulesForm(text: string) {
  const o = readOptions(text)
  const idle = moot(o)
  const plain = Object.values<Anomaly>(ANOMALIES).every((anomaly) => o[partOf(anomaly)[0]] === 'normal')
  return part('rules', BASICS.map((key) => (key === 'points' ? slider : row)(key, o[key])).join('')) + part('anomalies', Object.entries<Anomaly>(ANOMALIES).map(([id, anomaly]) => {
    const [key, value] = partOf(anomaly)
    const lost = idle.includes(key)
    return tile(`anomaly:${id}`, !lost && o[key] === value, lost, anomaly.icon, anomaly.name, lost ? 'Needs power-ups.' : about(anomaly))
  }).join(''), `<button data-do="reset:anomalies" class="usual"${off(plain)} aria-label="${plain ? 'At' : 'Back to'} the default: none">${icon(plain ? '<path d="M5 12.500l4.500 4.500L19 7.500"/>' : '<path d="M4.500 5v5h5M5 10a8 8 0 1 1-1 5"/>')}Default: none</button>`)
}

/** The rules after a button on this screen was pressed. */
export function press(does: string, text: string) {
  const [what, which, value] = does.split(':')
  const o = readOptions(text)
  const change = (changes: Partial<Record<Option, string>>) => writeOptions({ ...o, ...changes } as typeof o)
  if (what === 'reset') return which ? change(Object.fromEntries(Object.values<Anomaly>(ANOMALIES).map((anomaly) => [partOf(anomaly)[0], 'normal']))) : ''
  if (what === 'set') return change({ [which]: value })
  const [key, on] = partOf(ANOMALIES[which as keyof typeof ANOMALIES])
  return moot(o).includes(key) ? text : change({ [key]: o[key] === on ? 'normal' : on })
}

/** The rules after a slider was moved. The screen shows them at once, without drawing the slider that is being held again. */
export function slide(input: HTMLInputElement, text: string) {
  const key = input.id.slice(4) as Option
  const [value, word] = choicesOf(key)[Number(input.value)]
  input.setAttribute('aria-valuetext', word)
  const row = input.parentElement!
  row.style.setProperty('--at', `${Number(input.value) / Number(input.max)}`)
  row.toggleAttribute('data-changed', value !== 'normal')
  row.querySelector('b')!.innerHTML = worth(word, value === 'normal')
  const next = writeOptions({ ...readOptions(text), [key]: value })
  document.querySelector('[data-do="reset:"]')!.setAttribute('aria-disabled', String(!next))
  return next
}

/** Whether two games differ in nothing but speeds, sizes and the like, so that a match by one can go on by the other. */
export function sameCourt(a: string, b: string) {
  const rest = (text: string) => customOf(writeOptions({ ...readOptions(text), ...Object.fromEntries(BASICS.filter((key) => key !== 'powerups').map((key) => [key, 'normal'])) }))
  return rest(a) === rest(b)
}

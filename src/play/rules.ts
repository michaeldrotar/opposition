import { choicesOf, moot, OPTIONS, readOptions, writeOptions, type Option } from '../core/custom'
import { MUTATORS, type Mutator } from '../core/mutators'
import { KINDS } from '../core/powerups'
import { about } from './weekly'

/** The screen that sets the rules of a custom game. It turns one text, such as `points:9, stars:twin`, into the next. */

const SLIDERS: Option[] = ['points', 'ball', 'paddle', 'size', 'stamina', 'bursts']
/** Whether the kinds of power-ups are open. */
let open = false

const placeOf = (key: Option, value: string) => choicesOf(key).findIndex(([v]) => v === value)
const icon = (inside: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`

function slider(key: Option, value: string) {
  const choices = choicesOf(key)
  const most = choices.length - 1
  const at = placeOf(key, value)
  return `
      <div class="slide" style="--at:${at / most};--usual:${placeOf(key, 'normal') / most}">
        <label for="set-${key}">${OPTIONS[key].label}</label><b aria-hidden="true">${choices[at][1]}</b>
        <input type="range" id="set-${key}" data-do="slide-${key}" min="0" max="${most}" value="${at}" aria-valuetext="${choices[at][1]}">
      </div>`
}

/** What a mutator sets, as option and value. */
const partsOf = ({ custom }: Mutator) => custom.split(', ').map((part) => part.split(':') as [Option, string])
const isOn = (text: string, mutator: Mutator) => { const o = readOptions(text); return partsOf(mutator).every(([key, value]) => o[key] === value) }

/** Everything between the title of that screen and what to do with the rules. */
export function rulesForm(text: string) {
  const o = readOptions(text)
  return `
      <div class="title"><h3>Basics</h3><button data-do="reset:" class="link"${off(!writeOptions(o))}>Reset all</button></div>
      ${SLIDERS.map((key) => slider(key, o[key])).join('')}
      <div id="extras">${extras(text)}</div>`
}

const off = (is: boolean) => (is ? ' aria-disabled="true"' : '')
function extras(text: string) {
  const o = readOptions(text)
  const idle = moot(o)
  const none = idle.includes('net')
  const kinds = KINDS.filter((kind) => o[kind] === 'normal' && !idle.includes(kind))
  return `
      <h3>Mutators</h3>
      <div class="tiles">${Object.entries<Mutator>(MUTATORS).map(([id, mutator]) => {
        const lost = partsOf(mutator).every(([key]) => idle.includes(key))
        return `<button data-do="mutator:${id}" aria-pressed="${!lost && isOn(text, mutator)}"${off(lost)}>${icon(mutator.icon)}<b>${mutator.name}</b><small>${lost ? 'Needs power-ups.' : about(mutator)}</small></button>`
      }).join('')}</div>
      <h3 id="powerups">Power-ups</h3>
      <div class="choice" role="group" aria-labelledby="powerups"><div>${choicesOf('powerups').map(([value, word]) => `<button data-do="powerups:${value}" aria-pressed="${(none ? 'off' : o.powerups) === value}">${word}</button>`).join('')}</div></div>
      ${none ? '' : `<button data-do="which:" class="link which" aria-expanded="${open}">Choose which${kinds.length < KINDS.length ? ` (${kinds.length} of ${KINDS.length})` : ''}</button>${open ? `
      <div class="choice" role="group" aria-label="Which power-ups"><div class="kinds">${KINDS.map((kind) => `<button data-do="kind:${kind}" aria-pressed="${kinds.includes(kind)}"${off(idle.includes(kind))}>${OPTIONS[kind].label}</button>`).join('')}</div></div>` : ''}`}`
}

/** The rules after a button on this screen was pressed. */
export function press(does: string, text: string) {
  const [what, which] = does.split(':')
  const o = readOptions(text)
  const change = (changes: Partial<Record<Option, string>>) => writeOptions(readOptions(writeOptions({ ...o, ...changes } as typeof o)))
  if (what === 'reset') return ''
  if (what === 'which') open = !open
  if (what === 'powerups') return change({ powerups: which, ...(KINDS.every((kind) => moot(o).includes(kind) || o[kind] === 'off') && Object.fromEntries(KINDS.map((kind) => [kind, 'normal']))) })
  if (what === 'kind' && !moot(o).includes(which as Option)) return change({ [which]: o[which as Option] === 'off' ? 'normal' : 'off' })
  if (what === 'mutator') {
    const mutator: Mutator = MUTATORS[which as keyof typeof MUTATORS]
    if (partsOf(mutator).some(([key]) => !moot(o).includes(key))) return change(Object.fromEntries(partsOf(mutator).map(([key, value]) => [key, isOn(text, mutator) ? 'normal' : value])))
  }
  return text
}

/** The rules after a slider was moved. The screen shows them at once, without drawing the slider that is being held again. */
export function slide(input: HTMLInputElement, text: string) {
  const key = input.id.slice(4) as Option
  const [value, word] = choicesOf(key)[Number(input.value)]
  input.setAttribute('aria-valuetext', word)
  const row = input.parentElement!
  row.style.setProperty('--at', `${Number(input.value) / Number(input.max)}`)
  row.querySelector('b')!.textContent = word
  const next = writeOptions({ ...readOptions(text), [key]: value })
  document.querySelector('[data-do="reset:"]')!.setAttribute('aria-disabled', String(!next))
  // Without stamina and bursts, a Charge is of no use.
  if (extras(next) !== extras(text)) document.getElementById('extras')!.innerHTML = extras(next)
  return next
}

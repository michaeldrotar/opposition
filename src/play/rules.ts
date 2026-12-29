import { BASICS, choicesOf, customOf, moot, OPTIONS, readOptions, writeOptions, type Option } from '../core/custom'
import { ANOMALIES, type Anomaly } from '../core/anomalies'
import { KINDS, POWERUPS, ringed } from '../core/powerups'
import { about } from './weekly'

/** The screen that sets the rules of a custom game. It turns one text, such as `points:9, stars:twin`, into the next. */

const ROWS = BASICS.filter((key) => key !== 'points')

const icon = (inside: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`
const off = (is: boolean) => (is ? ' aria-disabled="true"' : '')
const changed = (is: boolean) => (is ? ' data-changed' : '')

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
        <label for="set-${key}">${OPTIONS[key].label}</label><b aria-hidden="true">${worth(word, value === 'normal')}</b>
        <input type="range" id="set-${key}" data-do="slide-${key}" min="0" max="${most}" value="${at}" aria-valuetext="${word}"><i aria-hidden="true">Default</i>
      </div>`
}
/** Every choice side by side. The default says so, chosen or not. */
const row = (key: Option, value: string, label: string = OPTIONS[key].label) => `
      <div class="option" role="group" aria-labelledby="of-${key}"${changed(value !== 'normal')}><span id="of-${key}">${label}</span>
        <div class="pick">${choicesOf(key).map(([v, word]) => `<button data-do="set:${key}:${v}" aria-pressed="${v === value}">${word}${v === 'normal' ? '<small>Default</small>' : ''}</button>`).join('')}</div>
      </div>`
const tile = (does: string, on: boolean, idle: boolean, drawing: string, name: string, text: string, more = '') =>
  `<button data-do="${does}" aria-pressed="${on}"${off(idle)}${more}>${icon(drawing)}<b>${name}</b><small>${text}</small></button>`

/** What an anomaly sets, as option and value. */
const partsOf = ({ custom }: Anomaly) => custom.split(', ').map((part) => part.split(':') as [Option, string])
const isOn = (text: string, anomaly: Anomaly) => { const o = readOptions(text); return partsOf(anomaly).every(([key, value]) => o[key] === value) }

/** Every option that an anomaly sets. */
const OPTIONAL = Object.values<Anomaly>(ANOMALIES).flatMap(partsOf).map(([key]) => key)

/** Everything between the title of that screen and what to do with the rules. */
export function rulesForm(text: string) {
  const o = readOptions(text)
  const idle = moot(o)
  const none = idle.includes('net')
  const anomalies = Object.entries<Anomaly>(ANOMALIES).map(([id, anomaly]) => {
    const lost = partsOf(anomaly).every(([key]) => idle.includes(key))
    return tile(`anomaly:${id}`, !lost && isOn(text, anomaly), lost, anomaly.icon, anomaly.name, lost ? 'Needs power-ups.' : about(anomaly))
  })
  return `
      <div class="title"><h3>Basics</h3><button data-do="reset:" class="link"${off(!writeOptions(o))}>Reset all</button></div>
      ${slider('points', o.points)}${ROWS.map((key) => row(key, o[key])).join('')}
      ${group('anomalies', '<h3 id="of-anomalies">Anomalies</h3>', 'none', OPTIONAL.every((key) => o[key] === 'normal'), anomalies.join(''))}
      <h3>Power-ups</h3>${row('powerups', none ? 'off' : o.powerups, 'How often')}
      ${group('kinds', '<span id="of-kinds">Which ones</span>', 'all', KINDS.every((kind) => o[kind] === 'normal'), KINDS.map((kind) => {
        const { name, about, color } = POWERUPS[kind]
        const lost = idle.includes(kind)
        return tile(`kind:${kind}`, !lost && o[kind] === 'normal', lost, ringed(kind), name, lost && !none ? 'Nothing to refill.' : about, ` style="--c:${color}"`)
      }).join(''))}`
}
/** Tiles to switch on and off. Beside their heading is the default, which says whether they are at it and is the way back. */
const group = (id: 'anomalies' | 'kinds', heading: string, usual: string, is: boolean, tiles: string) => `
      <div class="option" role="group" aria-labelledby="of-${id}"${changed(!is)}>
        <div class="title">${heading}<button data-do="reset:${id}" class="usual"${off(is)} aria-label="${is ? 'At' : 'Back to'} the default: ${usual}">${icon(is ? '<path d="M5 12.500l4.500 4.500L19 7.500"/>' : '<path d="M4.500 5v5h5M5 10a8 8 0 1 1-1 5"/>')}Default: ${usual}</button></div>
        <div class="tiles">${tiles}</div>
      </div>`

/** The rules after a button on this screen was pressed. */
export function press(does: string, text: string) {
  const [what, which, value] = does.split(':')
  const o = readOptions(text)
  const idle = moot(o)
  const change = (changes: Partial<Record<Option, string>>) => writeOptions(readOptions(writeOptions({ ...o, ...changes } as typeof o)))
  if (what === 'reset') return which ? change(Object.fromEntries((which === 'kinds' ? KINDS : OPTIONAL).map((key) => [key, 'normal']))) : ''
  // With every kind left out there are no power-ups. Asking for some brings all of them back.
  if (what === 'set') return change({ [which]: value, ...(which === 'powerups' && moot({ ...o, powerups: 'normal' }).includes('net') && Object.fromEntries(KINDS.map((kind) => [kind, 'normal']))) })
  if (what === 'kind' && !idle.includes(which as Option)) return change({ [which]: o[which as Option] === 'off' ? 'normal' : 'off' })
  if (what === 'anomaly') {
    const anomaly: Anomaly = ANOMALIES[which as keyof typeof ANOMALIES]
    if (partsOf(anomaly).some(([key]) => !idle.includes(key))) return change(Object.fromEntries(partsOf(anomaly).map(([key, value]) => [key, isOn(text, anomaly) ? 'normal' : value])))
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
  row.toggleAttribute('data-changed', value !== 'normal')
  row.querySelector('b')!.innerHTML = worth(word, value === 'normal')
  const next = writeOptions({ ...readOptions(text), [key]: value })
  document.querySelector('[data-do="reset:"]')!.setAttribute('aria-disabled', String(!next))
  return next
}

/** Whether two games differ in nothing but the basics, so that a match by one can go on by the other. */
export function sameCourt(a: string, b: string) {
  const rest = (text: string) => customOf(writeOptions({ ...readOptions(text), ...Object.fromEntries(BASICS.map((key) => [key, 'normal'])) }))
  return rest(a) === rest(b)
}

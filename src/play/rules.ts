import { choicesOf, customOf, moot, OPTIONS, readOptions, writeOptions, type Option } from '../core/custom'
import { ANOMALIES, type Anomaly } from '../core/anomalies'
import { KINDS, POWERUPS } from '../core/powerups'
import { TWISTS } from '../core/twists'
import { about } from './weekly'

/** The screen that sets the rules of a custom game. It turns one text, such as `points:9, stars:twin`, into the next. */

const ROWS: Option[] = ['ball', 'paddle', 'size', 'stamina', 'bursts']
const EVENTS: Record<keyof typeof TWISTS, string> = {
  eclipse: '<circle cx="12" cy="12" r="5.500"/><path d="M12 2.500v1M12 20.500v1M2.500 12h1M20.500 12h1M5.300 5.300l.7.700M18 18l.7.700M5.300 18.700l.7-.7M18 6l.7-.7M14.500 7.500a5.500 5.500 0 0 0 0 9"/>',
  snow: '<path d="M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>',
  perseids: '<path d="M3.500 20.500l7-7M3.500 14.500l3.500-3.500M9.500 20.500L13 17M15.500 3.500l1.300 3.700l3.700 1.300l-3.700 1.300l-1.300 3.700l-1.300-3.700l-3.700-1.300l3.700-1.300z"/>',
  midnight: '<path d="M12 8.500V3M12 15.500V21M8.500 12H3M15.500 12H21M9.500 9.500L5.600 5.600M14.500 14.500l3.900 3.900M9.500 14.500l-3.900 3.900M14.500 9.500l3.900-3.900"/>',
}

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
        <div>${choicesOf(key).map(([v, word]) => `<button data-do="set:${key}:${v}" aria-pressed="${v === value}">${word}${v === 'normal' ? '<small>Default</small>' : ''}</button>`).join('')}</div>
      </div>`
const tile = (does: string, on: boolean, idle: boolean, drawing: string, name: string, text: string, more = '') =>
  `<button data-do="${does}" aria-pressed="${on}"${off(idle)}${more}>${icon(drawing)}<b>${name}</b><small>${text}</small></button>`

/** What an anomaly sets, as option and value. */
const partsOf = ({ custom }: Anomaly) => custom.split(', ').map((part) => part.split(':') as [Option, string])
const isOn = (text: string, anomaly: Anomaly) => { const o = readOptions(text); return partsOf(anomaly).every(([key, value]) => o[key] === value) }

/** Everything between the title of that screen and what to do with the rules. */
export function rulesForm(text: string) {
  const o = readOptions(text)
  const idle = moot(o)
  const none = idle.includes('net')
  const anomalies = Object.entries<Anomaly>(ANOMALIES).map(([id, anomaly]) => {
    const lost = partsOf(anomaly).every(([key]) => idle.includes(key))
    const on = !lost && isOn(text, anomaly)
    return { on, html: tile(`anomaly:${id}`, on, lost, anomaly.icon, anomaly.name, lost ? 'Needs power-ups.' : about(anomaly)) }
  })
  return `
      <div class="title"><h3>Basics</h3><button data-do="reset:" class="link"${off(!writeOptions(o))}>Reset all</button></div>
      ${slider('points', o.points)}${ROWS.map((key) => row(key, o[key])).join('')}
      <h3 id="anomalies">Anomalies</h3>
      <div class="option" role="group" aria-labelledby="anomalies"${changed(o.event !== 'normal' || anomalies.some(({ on }) => on))}><span><small>Default: none</small></span>
        <div class="tiles">${o.event === 'normal' ? '' : event(o.event, o.light === 'normal')}${anomalies.map(({ html }) => html).join('')}</div>
      </div>
      <h3>Power-ups</h3>${row('powerups', none ? 'off' : o.powerups, 'How often')}
      <div class="option" role="group" aria-labelledby="kinds"${changed(!none && KINDS.some((kind) => o[kind] === 'off'))}><span id="kinds">Which ones &nbsp;<small>Default: all</small></span>
        <div class="tiles">${KINDS.map((kind) => {
          const { name, about, color, icon } = POWERUPS[kind]
          const lost = idle.includes(kind)
          return tile(`kind:${kind}`, !lost && o[kind] === 'normal', lost, `<g transform="translate(12 12) scale(.6)"><circle r="18"/><path d="${icon}"/></g>`, name, lost && !none ? 'Nothing to refill.' : about, ` style="--c:${color}"`)
        }).join('')}</div>
      </div>`
}
/** What a holiday adds, for as long as it is on. */
const event = (id: keyof typeof TWISTS, lit: boolean) =>
  tile('set:event:normal', true, false, EVENTS[id], TWISTS[id].name, `${id === 'midnight' && lit ? 'Every hit sets off a firework.' : about(TWISTS[id])} <u>Take off</u>`, ' class="event"')

/** The rules after a button on this screen was pressed. */
export function press(does: string, text: string) {
  const [what, which, value] = does.split(':')
  const o = readOptions(text)
  const idle = moot(o)
  const change = (changes: Partial<Record<Option, string>>) => writeOptions(readOptions(writeOptions({ ...o, ...changes } as typeof o)))
  if (what === 'reset') return ''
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
  const rest = (text: string) => customOf(writeOptions({ ...readOptions(text), ...Object.fromEntries([...ROWS, 'points'].map((key) => [key, 'normal'])) }))
  return rest(a) === rest(b)
}

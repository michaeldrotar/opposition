import { ANOMALIES, type Anomaly } from '../core/anomalies'
import { BASICS, moot, partOf, readOptions, SHOWN, toldOf, type Option, type Part } from '../core/custom'
import { row, tile } from './rules'

/** Which open games to show, as text like that of a game: they have all of it. Unlike there, a default can be asked for too, such as `points:normal, stars:twin`. */

const partsOf = (filter: string) => (filter ? filter.split(', ').map((part) => part.split(':') as Part) : [])
/** Without what no game can have together with the rest. */
const soughtBy = (filter: string) => { const idle = moot(readOptions(filter)); return partsOf(filter).filter(([key]) => !idle.includes(key)) }

/** The filter after a choice was picked, or picked again to take it back. */
export function sift(filter: string, key: Option, value: string) {
  const chosen = new Map(partsOf(filter))
  if (chosen.get(key) === value) chosen.delete(key)
  else chosen.set(key, value)
  return SHOWN.filter((k) => chosen.has(k)).map((k) => `${k}:${chosen.get(k)}`).join(', ')
}
export function fits(custom: string | undefined, filter: string) {
  const o = readOptions(custom)
  return soughtBy(filter).every(([key, value]) => o[key] === value)
}
export const siftedBy = (filter: string) => toldOf(soughtBy(filter))

/** Everything to pick from, in the same places as on the screen that makes a game. */
export function filterForm(filter: string) {
  const chosen = new Map(partsOf(filter))
  const idle = moot(readOptions(filter))
  return `
      <div class="title"><h3>Basics</h3><button data-do="clear" class="link"${filter ? '' : ' aria-disabled="true"'}>Clear all</button></div>
      ${BASICS.map((key) => row(key, chosen.get(key), 'want')).join('')}
      <div class="option" role="group" aria-labelledby="of-anomalies"><h3 id="of-anomalies">Anomalies</h3>
        <div class="tiles">${Object.values<Anomaly>(ANOMALIES).map((anomaly) => {
          const [key, value] = partOf(anomaly)
          const lost = idle.includes(key)
          return tile(`want:${key}:${value}`, !lost && chosen.has(key), lost, anomaly.icon, anomaly.name, lost ? 'Needs power-ups.' : '')
        }).join('')}</div>
      </div>`
}

import { LEVELS, PARTNER } from '../core/bots'
import { TOGETHER } from '../core/custom'
import { TICK, type Match } from '../core/sim'

/** The most hits in one rally, with a bot and with a person. */
export interface Best { bot: number; person: number }
export const noBest = (): Best => ({ bot: 0, person: 0 })
type Partner = keyof Best

export const isTogether = (custom?: string) => custom === TOGETHER

/** Keep a rally if it is the longest so far. True if it is. */
export function keep(best: Best, partner: Partner, hits: number) {
  if (hits <= best[partner]) return false
  best[partner] = hits
  return true
}

const hits = (n: number) => `${n} ${n === 1 ? 'hit' : 'hits'}`
const minutes = (ticks: number) => {
  const s = Math.floor(ticks * TICK)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Where a game of Together starts. `list`: those who wait for a partner. `icon`: of a bot. */
export const intro = ({ best, list, icon, back, online, note }: { best: Best; list: string; icon: string; back: string; online: boolean; note: string }) => `
    <section class="card menu">${back}
      <h2>Together</h2>
      <p>Two players keep one rally going. With every hit the ball gets faster and your paddles get shorter. It ends when a ball gets past either of you. Any power-up helps you both.</p>
      ${best.bot || best.person ? `<p class="bests">Best rally: ${[best.bot && `<b>${hits(best.bot)}</b> with a bot`, best.person && `<b>${hits(best.person)}</b> with a person`].filter(Boolean).join(', ')}</p>` : ''}
      ${list && `<h3>Waiting for a partner</h3><div class="ranks">${list}</div>`}
      <div class="ways"><button data-do="partner" ${list ? '' : 'data-first'}>${icon}<b>Play with a bot</b><small>${LEVELS[PARTNER].name}, the pro, is ready right away</small></button></div>
      ${online ? `<h3>Play with a person</h3>
      <div class="ways pair">
        <button data-do="hostCustom"><b>Public</b><small>Anybody online can join</small></button>
        <button data-do="privateCustom"><b>Private</b><small>Only with your link or code</small></button>
      </div>${note}` : ''}
    </section>`

/** How it went, for both players alike. `foot` is what comes below: news of the partner and the buttons. */
export const outcome = (match: Match, best: Best, partner: Partner, name: string, record: boolean, foot: string) => `
    <section class="card"><h2>${record ? 'Your best rally yet' : 'The rally is over'}</h2>
      <p class="with">You and ${name}</p>
      <p class="score">${match.rally}</p>
      <p>${match.rally === 1 ? 'hit' : 'hits'} together in ${minutes(match.tick)}</p>
      ${record || !best[partner] ? '' : `<p>Your best with a ${partner}: ${hits(best[partner])}</p>`}
      ${foot}
    </section>`

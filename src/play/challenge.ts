import { LEVELS } from '../core/bots'
import { levelOf, messageOf, numberOf, scored as scoreText, tally, type Point } from '../core/challenge'
import { dayOf } from '../core/day'
import { now } from '../core/now'

/** A day's challenge being played. `points` once it is over. */
export interface Challenge { day: number; scored: boolean; points?: Point[] }

export const today = () => dayOf(now())

/** The last scored try. It has no points until it has been played to the end. */
interface Try { day: number; points?: Point[] }
const KEY = 'opposition.challenge'
/** What this tab knows, also when the browser keeps nothing. */
let mine: Try | null = null
const stored = (): Try | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }
function write(last: Try) { try { localStorage.setItem(KEY, JSON.stringify(last)) } catch { /* A private window forgets. */ } }

/** Asks the browser every time, because another tab may have used the try. */
export const triedOn = (day: number) => [mine, stored()].find((last) => last?.day === day) ?? null
/** Use up the scored try of a day. False if that has already happened. */
export function useTry(day: number) {
  if (triedOn(day)) return false
  write((mine = { day }))
  return true
}
/** Keep how it went, unless another tab is on a later day by now. */
export function finishTry(day: number, points: Point[]) {
  mine = { day, points }
  if ((stored()?.day ?? day) === day) write(mine)
}

/** Keep the time until the next challenge right. True when a new day has begun. */
let shown = today()
export function turnDay() {
  for (const el of document.querySelectorAll<HTMLElement>('.next')) {
    const s = Math.ceil(((Number(el.dataset.day) + 1) * 86_400_000 - now()) / 1000)
    const two = (n: number) => String(n).padStart(2, '0')
    const text = s > 0 ? `Next challenge in ${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : 'The next challenge is here.'
    if (el.textContent !== text) el.textContent = text
  }
  const was = shown
  shown = today()
  return was !== shown
}

/** `failed` if the browser would neither share nor copy. */
let shared: 'copied' | 'failed' | null = null
const message = (day: number, points: Point[]) => messageOf(day, points, `${location.origin}/play?challenge`)
/** Open the phone's share sheet, or copy the result where there is none. */
export async function shareResult(day: number, points: Point[], sheet: boolean, paint: () => void) {
  const text = message(day, points)
  if (sheet) {
    try { return await navigator.share({ text }) } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  shared = await navigator.clipboard.writeText(text).then(() => 'copied' as const, () => 'failed' as const)
  paint()
  if (shared === 'copied') setTimeout(() => { shared = null; paint() }, 2500)
}

const course = (points: Point[]) => `<p class="course" role="img" aria-label="Points in order: ${points.map((p) => (p.won ? 'won' : 'lost')).join(', ')}">${points.map((p) => `<i${p.won ? ' class="won"' : ''}></i>`).join('')}</p>`
const outcome = (points: Point[]) => `
      <p class="score">${scoreText(points)} <small>of 1,000</small></p>
      ${course(points)}`
const shareButton = (sheet: boolean, first: boolean) => `<button data-do="shareResult"${first ? ' data-first class="main"' : ''}>${shared === 'copied' ? 'Copied' : sheet ? 'Share result' : 'Copy result'}</button>`
const written = (day: number, points: Point[]) => (shared === 'failed' ? `<p class="address message">${message(day, points)}</p>` : '')
const next = (day: number) => `<p class="note next" data-day="${day}"></p>`

/** What the button on the start screen says. */
export function teaser() {
  const tried = triedOn(today())
  return !tried ? 'One scored try, the same match for all' : tried.points ? `You scored ${scoreText(tried.points)} today` : 'You’ve used today’s try'
}

/** The screen before and after the scored try. */
export function challengeScreen(back: string, sheet: boolean, waiting: boolean) {
  const day = today()
  const { name, label, color } = LEVELS[levelOf(day)]
  const tried = triedOn(day)
  const rival = `<p class="big"><i class="dot" style="--c:${color}"></i>${name} <small>${label} AI</small></p>`
  const body = !tried ? `${rival}
      <p>One match to 7. Today everybody gets this rival, the same serves and the same power-ups.</p>
      <p>You can score up to 1,000. A point you win counts more the sooner you win it. A point you lose still counts a little for every ball you returned.</p>
      <p class="ask">You have one scored try. Starting uses it up, even if you leave or close the page.</p>${waiting ? '<p class="note">Starting also takes you out of the line for an online match.</p>' : ''}
      <div class="row"><button data-do="try" data-first class="main">Start my scored try</button></div>`
    : tried.points ? `${outcome(tried.points)}
      <p>You ${scoreline(tried.points)} against ${name}.</p>${written(day, tried.points)}
      <div class="row">${shareButton(sheet, true)}<button data-do="retry">Play again without scoring</button></div>`
    : `${rival}
      <p>You left today’s scored try before the end, so it has no score. You can still play the match.</p>
      <div class="row"><button data-do="retry" data-first class="main">Play without scoring</button></div>`
  return `
    <section class="card menu">${back}
      <h2>Daily challenge #${numberOf(day)}</h2>
      ${body}
      ${next(day)}
    </section>`
}
const scoreline = (points: Point[]) => `${points.at(-1)!.won ? 'won' : 'lost'} ${tally(points)}`

/** The result of a match that has just ended. */
export function challengeResult({ day, scored, points = [] }: Challenge, sheet: boolean, prize: string, extra: string) {
  const { name } = LEVELS[levelOf(day)]
  const counted = triedOn(day)?.points
  const late = today() !== day
  return `
    <section class="card"><h2>${points.at(-1)?.won ? `You beat ${name}` : `${name} wins`}</h2>
      ${outcome(points)}
      <p>Daily challenge #${numberOf(day)}, ${scoreline(points)}</p>
      ${scored ? written(day, points) : `<p>This one didn’t count. ${counted ? `Your score is ${scoreText(counted)}.` : 'Your scored try has no score.'}</p>`}${prize}
      <div class="row">${scored ? shareButton(sheet, true) : ''}${late ? `<button data-do="challenge"${scored ? '' : ' data-first class="main"'}>Today’s challenge</button>` : ''}<button data-do="replay">Watch replay</button><button data-do="retry"${scored || late ? '' : ' data-first class="main"'}>Play again${scored ? ' without scoring' : ''}</button><button data-do="home">Main menu</button></div>
      ${next(day)}${extra}
    </section>`
}

/** The buttons of the pause screen. */
export const challengePause = ({ scored }: Challenge) => `${scored ? '<p class="ask">This is your scored try. If you leave, it has no score.</p>' : ''}
        <div class="row"><button data-do="resume" data-first class="main">Resume</button><button data-do="settings">Settings</button>${scored ? '' : '<button data-do="retry">Start over</button>'}<button data-do="challenge">Leave</button></div>`

import { LEVELS } from '../core/bots'
import { readOptions } from '../core/custom'
import { now } from '../core/now'
import { COSMETICS, messageOf, rewardOf, ruleBy, ruleOf, scored, scoreOf, startOf, tally, TOP, weekOf, type Cosmetic, type Point, type Result, type Rule } from '../core/weekly'
import { opponents } from './opponents'

/** The week's match against the AI of some level, being played or just played. `points` and `best`, whether it is the best of the week so far, once it is over. */
export interface Challenge { week: number; level: number; points?: Point[]; best?: boolean }
/** Those that were earned, and whether each is turned on. */
type Earned = Partial<Record<Cosmetic, boolean>>
type Choice = (id: string, label: string, options: [does: string, text: string, on: boolean][]) => string

export const thisWeek = () => weekOf(now())
/** The week that has these rules. A search or a match that began last week keeps the ones from then. */
export const weekWith = (custom: string) => { const week = thisWeek(); return ruleOf(week).custom === custom ? week : week - 1 }

/** What a rule says on this screen. */
export const about = (rule?: Rule) => (!rule ? '' : rule.tall && innerHeight > innerWidth ? rule.tall : rule.about)

/** The best match of a week against the AI. */
interface Best extends Result { week: number }
const KEY = 'opposition.weekly'
/** What this tab knows, also when the browser keeps nothing. */
let mine: Best | null = null
/** Scores from before the rival could be chosen don't name one: it was always Procyon. */
const stored = (): Best | null => { try { return { level: 3, ...JSON.parse(localStorage.getItem(KEY)!) } } catch { return null } }
/** Asks the browser every time, because another tab may have done better. */
export const bestOf = (week: number) => [mine, stored()].filter((b) => b?.week === week).map((b) => ({ points: b!.points, level: b!.level })).sort((a, b) => scoreOf(b.points) - scoreOf(a.points))[0]
/** Keep a match if it is the best of its week, unless another tab is in a later week by now. False if there was one as good. */
export function keep(week: number, result: Result) {
  const best = bestOf(week)
  if (best && scoreOf(best.points) >= scoreOf(result.points)) return false
  mine = { week, ...result }
  if ((stored()?.week ?? week) <= week) try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch { /* A private window forgets. */ }
  return true
}

const HOUR = 3_600_000
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'} left`
const left = () => {
  const hours = Math.ceil((startOf(thisWeek() + 1) - now()) / HOUR)
  return hours > 24 ? count(Math.ceil(hours / 24), 'day') : count(hours, 'hour')
}
/** By this player's clock. */
const end = () => {
  const at = new Date(startOf(thisWeek() + 1))
  return `${at.toLocaleDateString('en-US', { weekday: 'long' })} at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
/** True when what the screens say about the time has changed. */
let shown = Math.floor(now() / HOUR)
export function turned() {
  const was = shown
  shown = Math.floor(now() / HOUR)
  return was !== shown
}

/** `failed` if the browser would neither share nor copy. */
let shared: 'copied' | 'failed' | null = null
const message = (week: number) => messageOf(week, bestOf(week), `${location.origin}/play?weekly`)
/** Open the phone's share sheet with the best result of a week, or copy it where there is none. */
export async function shareBest(week: number, sheet: boolean, paint: () => void) {
  const text = message(week)
  if (sheet) {
    try { return await navigator.share({ text }) } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  shared = await navigator.clipboard.writeText(text).then(() => 'copied' as const, () => 'failed' as const)
  paint()
  if (shared === 'copied') setTimeout(() => { shared = null; paint() }, 2500)
}
const shareButton = (sheet: boolean, what: string, look = '') => `<button data-do="shareBest" class="${look}">${shared === 'copied' ? 'Copied' : `${sheet ? 'Share' : 'Copy'} ${what}`}</button>`
const written = (week: number) => (shared === 'failed' ? `<p class="address message">${message(week)}</p>` : '')

/** What the start screen says about it. */
export const teaser = () => { const rule = ruleOf(thisWeek()); return `${rule.name}. ${about(rule)}<br>${left()}` }

/** `waiting`: how many players wait for somebody to play it with. `null`: there is no online play. */
export function weeklyScreen(back: string, sheet: boolean, waiting: number | null, earned: Earned) {
  const week = thisWeek()
  const rule = ruleOf(week)
  const best = bestOf(week)
  const reward = rewardOf(rule)
  const item = reward && COSMETICS[reward].name.toLowerCase()
  const { points } = readOptions(rule.custom)
  return `
    <section class="card menu">${back}
      <h2>${rule.name}</h2>
      <p>${about(rule)}</p>
      <p class="note">First to ${points === 'normal' ? 7 : points} · Until ${end()} · ${left()}</p>${reward ? `
      <p class="prize">${reward in earned ? `You’ve earned the <b>${item}</b>.` : `Finish a match, win or lose, to earn the <b>${item}</b>.`}</p>` : ''}
      <div class="ways plain">${opponents(waiting !== null, waiting ? ['Find a player', `${waiting === 1 ? 'Somebody is' : `${waiting} players are`} waiting for you`] : undefined, true, best ? `Your best this week: ${scored(best.points)}, against ${LEVELS[best.level].name}` : `The same match for everybody, up to ${TOP.toLocaleString('en-US')} points`)}
      </div>
      <div class="note foot"><span>Next week: ${ruleOf(week + 1).name}. <a href="/#year">See the whole year</a></span>${best ? shareButton(sheet, 'my best', 'link') : ''}</div>${best ? written(week) : ''}
    </section>`
}

const course = (points: Point[]) => `<p class="course" role="img" aria-label="Points in order: ${points.map((p) => (p.won ? 'won' : 'lost')).join(', ')}">${points.map((p) => `<i${p.won ? ' class="won"' : ''}></i>`).join('')}</p>`

/** The result of a match against the AI that has just ended. */
export function weeklyResult({ week, level, points = [], best }: Challenge, sheet: boolean, prize: string, extra: string) {
  const { name, label } = LEVELS[level]
  const next = LEVELS[level + 1]
  const won = points.at(-1)?.won
  const late = thisWeek() !== week
  const first = late ? '' : ' data-first class="main"'
  const top = bestOf(week)
  return `
    <section class="card"><h2>${won ? `You beat ${name}` : `${name} wins`}</h2>
      <p class="score">${scored(points)} <small>of 1,000</small></p>
      ${course(points)}
      <p>${ruleOf(week).name}, ${won ? 'won' : 'lost'} ${tally(points)} against ${name}, the ${label.toLowerCase()} AI. ${best ? 'That’s your best score of the week.' : `Your best score of the week is ${scored(top.points)}, against ${LEVELS[top.level].name}.`}</p>
      <p class="note">A point you win counts more the sooner you win it. A point you lose still counts a little for every ball you returned.</p>${written(week)}${prize}
      <div class="row">${late ? '<button data-do="weekly" data-first class="main">This week’s challenge</button>' : ''}${won && next ? `<button data-do="next"${first}>Face ${next.name}</button><button data-do="again">Play again</button>` : `<button data-do="again"${first}>Play again</button><button data-do="bots">Change rival</button>`}${shareButton(sheet, best ? 'result' : 'my best')}<button data-do="replay">Watch replay</button><button data-do="home">Main menu</button></div>${extra}
    </section>`
}

/** With the result of the match that earned it. */
export const prize = (cosmetic: Cosmetic) => `<p class="prize" role="status"><b>You earned the ${COSMETICS[cosmetic].name.toLowerCase()}!</b> It’s yours to keep. Turn it on or off in the settings.</p>`

/** The switches for what was earned, for the settings. */
export const rewards = (choice: Choice, earned: Earned) => (Object.keys(COSMETICS) as Cosmetic[]).filter((c) => c in earned)
  .map((c) => choice(`wear-${c}`, `${COSMETICS[c].name}. ${COSMETICS[c].about}`, [[`${c}-on`, 'On', !!earned[c]], [`${c}-off`, 'Off', !earned[c]]])).join('')

/** What finishing a match by these rules earns, if they are a holiday's. */
export const earns = (custom: string) => rewardOf(ruleBy(custom))

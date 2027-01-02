import '../arrive'
import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces'
import { sharedKey } from 'stubworks/keys'
import { openLoop } from 'stubworks/loop'
import { Sound } from '../audio/sound'
import { Gfx } from '../gfx/gfx'
import { Bot, FIRST, LAST, LEVELS, MANY } from '../core/bots'
import { changesOf, customOf, madeOf, type Option } from '../core/custom'
import { report, reportLeaving } from '../core/report'
import { MEETINGS, PLACEMENT } from '../core/rank'
import type { Saved } from '../core/saved'
import { Match, SHOTS, Tape, TICK, type MatchEvent, type ShotKind } from '../core/sim'
import { COSMETICS, HOLIDAYS, holidayOf, titleOf, type Cosmetic } from '../core/holidays'
import { clock } from '../net/clock'
import { PAUSES, type Ask, type Duel } from '../net/duel'
import { account, followAccount, lookAgain, signIn } from '../net/account'
import { catchUp, followHolidays, holidaysOn, holidaysPending } from '../net/holidays'
import { canMeet, check, dropCode, findGame, followGames, followInvitation, followReach, reached, syncSaves } from '../net/lobby'
import { colorOf, isName, randomName } from '../net/names'
import { star } from '../star'
import { CODE_LETTERS, toCode, type GameMode, type Invitation, type Kind, type OpenGame, type Way } from '../net/room'
import { Session, type Ending } from '../net/session'
import { ACCOUNT_PAGE, mayDevelop } from '../net/studio'
import { dayOf, followWeeks, isPast, pastWeeks, thisWeek, weekOf } from '../net/weeks'
import { button, card, NEEDS, off, row, stopped } from './cards'
import { Court, YOU } from './court'
import { light } from '../scenes/fx'
import { Hands, type Means } from './hands'
import { earns, holidayButtons, holidayScreen, onNow, prize } from './holidays'
import { icon, PAUSE, PLAY } from './icons'
import { Keeper, storage } from './keeper'
import { Details } from './details'
import { DEVICE, deviceOf, keepDevice, type Device } from './device'
import { filterForm, fits, sift, siftedBy } from './filter'
import { alike, leaves, named, opens, stands, waits, type Lobby, type Stage } from './lobbies'
import { opponents } from './opponents'
import type { Way as Step } from './focus'
import { Pad } from './pad'
import { paddles } from './paddles'
import { pausing } from './pausing'
import { intro, press, rulesForm, sameCourt, slide } from './rules'
import { picks, starred, used, type Shelf } from './shelf'
import { icons, namesOf, rowsOf } from './tags'
import { about, teaser, weeklyScreen } from './weekly'
import './icons.css'
import './rules.css'
import './style.css'

// Not in the page itself, because arrive.ts may bring somebody's wish not to be counted.
document.head.append(Object.assign(document.createElement('script'), { src: 'https://www.stayputgames.com/count.js' }))

/** `home` leads to `versus`, the standard game, to the `weekly` challenges, to a `holiday` while it is on and to `online`, the custom games to join. `custom` is the screen to make one on. `bots` picks an AI for any of them. `code` is for typing in a friend's. `invite` is where a friend's link leads. `account` asks to sign in. `wait` is the lobby, where a player waits for another. `found` counts down to an online match. `lost` is an online game that has come to an end. */
type Mode = 'home' | 'versus' | 'code' | 'bots' | 'custom' | 'weekly' | 'holiday' | 'online' | 'invite' | 'account' | 'wait' | 'lost' | 'found' | 'play' | 'pause' | 'over' | 'replay'
/** Where a game can be chosen. */
type Root = 'versus' | 'custom' | GameMode
/** What a game changes about the rules, which is nothing for the standard game, and where it was chosen. */
interface Game extends Kind { custom: string; root: Root }
const MENUS: Mode[] = ['home', 'versus', 'code', 'bots', 'custom', 'weekly', 'holiday', 'online', 'invite', 'account', 'wait', 'lost']

const TITLE = 'Parallax Duel · Play the demo'
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** Leaves alone what says so already. */
const say = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text }
/** The things of the player, and what the page does when they change without it. */
const news = { on: () => {}, left: () => {}, told: () => {} }
const box = storage()
const device = deviceOf(box)
// From now on it stays as it is, whoever signs in.
keepDevice(box, device)
const keeper = new Keeper(box, syncSaves, () => news.on(), () => news.left(), () => news.told())
const { saved } = keeper
const save = () => keeper.save()

const ICON = {
  versus: icon('<path d="M4.500 5.500v7M19.500 11.500v7"/><circle cx="12" cy="12" r="1.800"/>'),
  custom: icon('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>'),
  week: icon('<path d="M4 6h16v14H4zM4 10.500h16M8.500 3.500V6M15.500 3.500V6"/><circle cx="12" cy="15.200" r="1.600"/>'),
  add: icon('<path d="M12 5v14M5 12h14"/>'),
  filter: icon('<path d="M4 6.500h16M7 12h10M10 17.500h4"/>'),
  play: PLAY,
  pause: PAUSE,
  here: icon('<circle cx="12" cy="8" r="4"/><path d="M4.500 20c1-4.500 4-6 7.500-6s6.500 1.500 7.500 6"/>'),
  connecting: icon('<path d="M12 4a8 8 0 1 1-8 8"/>'),
  ended: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  offline: icon('<path d="M12 5v8M12 18v.500"/>'),
  gear: icon('<path d="M18.4 10.3L21.2 10.5L21.2 13.5L18.4 13.7L17.7 15.3L19.5 17.5L17.5 19.5L15.3 17.7L13.7 18.4L13.5 21.2L10.5 21.2L10.3 18.4L8.7 17.7L6.5 19.5L4.5 17.5L6.3 15.3L5.6 13.7L2.8 13.5L2.8 10.5L5.6 10.3L6.3 8.7L4.5 6.5L6.5 4.5L8.7 6.3L10.3 5.6L10.5 2.8L13.5 2.8L13.7 5.6L15.3 6.3L17.5 4.5L19.5 6.5L17.7 8.7z"/><circle cx="12" cy="12" r="2.800"/>'),
  sound: icon('<path d="M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>'),
  mute: icon('<path d="M4 9.500v5h3.500L12 18.500V5.500L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>'),
}

const CONTROLS: Record<'touch' | 'desk', [what: string, how: string][]> = {
  touch: [['Move', 'Drag anywhere'], ['Boost', 'Tap the Boost button']],
  desk: [['Move', 'Mouse or arrow keys'], ['Boost', 'Click or Space'], ['Pause', 'Esc'], ['Sound', 'M']],
}
/** Those of the menus, as a controller has them too. */
const KEYS: [what: string, how: string][] = [['Select', '<kbd>Enter</kbd>'], ['Back', '<kbd>Esc</kbd>'], ['Details', '<kbd>I</kbd>']]
const list = (controls: [what: string, how: string][]) => controls.map(([what, how]) => `<div><dt>${what}</dt><dd>${how}</dd></div>`).join('')

$('ui').innerHTML = `
  <header id="bar"><div id="who"></div><div id="row"><dl id="legend"></dl><button id="details" aria-label="Details" aria-pressed="false" hidden></button></div><div id="search"><i></i><p id="stands" role="status"></p><time id="since"></time><button data-do="lobby" aria-labelledby="stands" title="Show lobby" hidden></button></div><div class="tools"><button id="mute" class="icon"></button><button id="stop" class="icon"></button><button id="gear" class="icon" aria-label="Settings" title="Settings">${ICON.gear}</button></div></header>
  <p id="hint" role="status"></p>
  <div id="count" role="status"></div>
  <button id="boost" aria-label="Boost"><i></i><span>Boost</span></button>
  <div id="film"><span>Replay</span><button data-do="speed" id="speed">1×</button><button data-do="skip">Next point</button><button data-do="leave">Done</button></div>
  <main id="sheet" tabindex="-1"></main>`

function start() {
  let gfx: Gfx
  try {
    gfx = new Gfx($<HTMLCanvasElement>('view'), $<HTMLCanvasElement>('over'))
  } catch {
    report('game_error', { error: 'No graphics' })
    $('sheet').innerHTML = '<section class="card"><h2>Parallax Duel couldn’t start</h2><p>Check that WebGL 2 is enabled or try another browser.</p></section>'
    document.body.dataset.mode = 'home'
    return
  }
  const sound = new Sound(() => device.heard)
  const court = new Court(gfx, sound)
  let mode: Mode = 'home'
  let match = new Match(1)
  let tape = new Tape(1)
  let bots: Bot[] = []
  /** How far a replay has got. */
  let at = 0
  let speed = 1
  let acc = 0
  let shots: Partial<Record<ShotKind, number>> = {}
  let boosts = 0
  /** The last match was against the same rival by the same rules, and was played to the end. */
  let rematch = false
  /** This match against an AI began while waiting for a player, who would end it. */
  let searching = false
  /** What this match can earn, and what the last one did. */
  let reward: Cosmetic | undefined
  let earned: Cosmetic | null = null
  /** This match is a challenge of a past week. */
  let older = false
  /** Set at the end of a match, to let the last point be seen. */
  let ending = 0
  /** The online game this player is in, if any. */
  let online: Session | null = null
  /** For an opponent, which goes on while playing a bot. */
  const waiting = () => !!online && typeof online.way === 'string' && !online.duel
  /** When that began, and when somebody turned up. */
  let since = 0
  let met = 0
  /** What was on the screen when an opponent turned up. It stays there while the countdown begins. */
  let before: Match | null = null
  /** How the last online game was entered, and from which screen if it was picked. */
  let way: Way = 'host'
  let from: 'online' | 'code' | 'home' = 'home'
  /** The AI to play while waiting is being picked, from the lobby. */
  let meanwhile = false
  /** The lobby is open on top of a paused match against an AI. */
  let held = false
  /** The player chose something that closes the lobby, and is asked about it first. `spot` is where they chose it. */
  let leaving: { goal: string; then: () => void; spot: string | null } | null = null
  /** The search for an opponent has ended for this reason, unnoticed so far. */
  let missed: Ending | null = null
  /** The next match, and the last online game. */
  let game: Game = { custom: '', root: 'versus' }
  let hosted = game
  /** The rules on the screen to make a game. They stay for as long as this session of the browser, or until its player signs out. */
  let form = ''
  try { form = madeOf(sessionStorage.getItem('opposition-form') ?? '') } catch { /* It can’t be kept. */ }
  function remember(text: string) {
    form = text
    try { sessionStorage.setItem('opposition-form', text) } catch { /* A private window forgets. */ }
  }
  /** The saved settings as they were when that screen opened. They keep their places until it closes, whatever happens to their stars. */
  let shelf: Shelf = saved
  /** What the open games on the list have to have, and whether that is being chosen. */
  let filter = ''
  let filtering = false
  /** The past week on the screen of the weekly challenge, by when it began, or this week. */
  let past: number | undefined
  /** Who the last online match was against. They may have left since. */
  let rival: { name: string; wins: number[]; session: Session; mode?: GameMode; week?: number } | null = null
  /** The bot to play against, or the last one. `saved.level` can change with what the player does on another device. */
  let facing = saved.level
  const bot = () => LEVELS[facing]
  /** Keeps an online game going, also while the page is hidden: a match at full speed, and a lobby or a finished match with a few looks a second. */
  let ticker: ReturnType<typeof clock> | undefined
  const pace = () => (online?.duel?.sure.winner === null ? 16 : 100)
  /** The kind of match, for the counts. Never who the other player is. */
  const kind = () => ({ ...(rival ? { against: 'player', way: typeof way === 'string' ? way : 'join' } : { against: 'ai', rival: bot().name }), ...(tape.setup.custom && { rules: tape.setup.custom }), ...counted(playing(), older), ...(searching && { searching }) })
  const counted = ({ mode, custom }: Kind, past: boolean) => ({ ...(mode && { mode }), ...(mode === 'holiday' && { holiday: holidayOf(custom)?.id }), ...(past && { past }) })
  /** The match on the court. */
  const playing = (): Kind => { const { mode, week } = rival ?? game; return { custom: match.custom, mode, week } }
  /** The holiday that has these rules, or that week’s challenge. */
  const ruleOf = ({ mode, custom, week }: Kind) => (mode === 'holiday' ? holidayOf(custom) : weekOf(week))
  /** The one that is being played, unless that week has had other rules since the match began. */
  const played = () => { const found = ruleOf(playing()); return found?.custom === match.custom ? found : undefined }
  /** What this player asks of the online match besides moving, and whether that has yet to arrive there. */
  let ask: Ask = null
  let asking = false
  /** They have just asked for another minute. */
  let staying = false
  /** Who had paused it when last seen. */
  let holder: Duel['holder'] = null
  /** The pause screen is open without a pause, because this player has none to take. */
  let aside = false
  /** The players have been asked whether they are still there. */
  let late = false
  /** The other player ended this player's pause. */
  let ended = false
  let why: Ending = 'left'
  /** Who is hosting, as far as is known. */
  let games: OpenGame[] | null = null
  let listed = true

  const hands = new Hands($('view'), (x, y) => court.across(x, y), () => mode === 'play')
  hands.onChange = () => { shape(); hint(); legend() }
  const pad = new Pad(hands, {
    playing: () => mode === 'play',
    upright: () => court.tall,
    back: () => escape(),
    pause: () => { if (mode === 'play' || mode === 'pause') escape() },
    menu: () => { if (mode === 'home' && !leaving) $('gear').click() },
    settings: () => $('gear').click(),
    details: () => details.toggle(),
    lost: () => { if (mode === 'play' && ending <= 0 && (online?.duel?.canPause ?? true)) hold() },
  })
  const details = new Details($('sheet'), $('details'))
  const desk = () => (device.followMouse ? CONTROLS.desk : [['Move', 'Arrow keys'], ...CONTROLS.desk.slice(1)]) as typeof CONTROLS.desk
  /** The controls for what is in use, wherever they are listed. */
  const controls = (touch = hands.means === 'touch') => list(hands.means === 'pad' ? [...pad.controls().pad, ...pad.controls().menu] : touch ? CONTROLS.touch : [...desk(), ['Details', 'I']])
  /** Whether the focus is what the player goes by, instead of a pointer. */
  const focused = () => hands.means === 'keys' || hands.means === 'pad'
  /** How to focus something: where it is shows with the keyboard only. */
  const visibly = (preventScroll = false) => ({ preventScroll, focusVisible: hands.means === 'keys' }) as FocusOptions
  /** On the main menu, with nothing to go back to. */
  const atHome = () => mode === 'home' && !inSettings && !leaving
  function legend() {
    const on = hands.means === 'pad'
    document.body.classList.toggle('pad', on)
    const [select, goes, more] = on ? pad.controls().menu : KEYS
    $('legend').innerHTML = list(mode === 'play' ? (on ? pad.controls().pad : desk()) : !focused() ? [] : !atHome() ? [select, goes] : [select, on ? pad.controls().home : ['Settings', '<kbd>Esc</kbd>']])
    $('details').innerHTML = `Details${hands.means === 'touch' ? '' : more[1]}<i></i>`
    // Nothing else on the screen changes, because a finger may be on it.
    const keys = document.querySelector('.keys')
    if (keys) keys.innerHTML = controls(touchy())
  }

  const seed = () => crypto.getRandomValues(new Uint32Array(1))[0] | 0
  const hue = (level: number) => light(LEVELS[level].color)

  /** Two bots play behind the menu. */
  function attract(custom = '') {
    match = new Match(seed(), { custom })
    bots = [new Bot(LEVELS[5], 0, seed()), new Bot(LEVELS[4], 1, seed())]
    court.dress(YOU, hue(1))
    court.clear()
  }

  const inMenu = () => MENUS.includes(mode)
  /** Have two bots play by these rules, unless they already do. */
  const backdrop = (custom = '') => { if (!inMenu() || held || match.custom !== custom) attract(custom) }
  /** An online match goes on in all of these. */
  const inMatch = () => mode === 'found' || mode === 'play' || mode === 'pause'
  /** The settings are open, on top of a menu, the pause screen or a replay, or while an online match is about to start. */
  let inSettings = false
  /** The browser's own way back goes back one screen as well, instead of out of the game. */
  const step = () => { if (!history.state?.inside) history.pushState({ inside: true }, '') }
  /** Take what the address asks for out of it. */
  const tidy = () => history.replaceState(history.state, '', location.pathname)
  /** A pause shows its buttons only after a moment, so that a click or a key meant for the match presses none of them. */
  let settling = 0
  function settle() {
    document.body.classList.remove('settling')
    $('sheet').querySelector<HTMLElement>('[data-first]')?.focus(visibly(true))
  }
  function show(to: Mode) {
    if (to !== 'online' && to !== 'invite' && to !== 'weekly' && to !== 'holiday') unfollow()
    if (mode === 'invite') tidy()
    mode = to
    if (to === 'home') catchUp()
    held &&= to === 'wait'
    inSettings = false
    leaving = null
    document.body.dataset.mode = to
    const { mode: of, custom } = to === 'wait' ? hosted : rival ? playing() : game
    document.body.dataset.holiday = of === 'holiday' ? holidayOf(custom)?.id : ''
    document.body.classList.toggle('lobby', inMenu())
    document.body.classList.toggle('boostless', !match.terms.boosts)
    acc = 0
    court.marker = !inMenu() || held
    if (to !== 'play') court.cursor = null
    // The screen of a holiday shows what it earns on the court behind it.
    const shows = to === 'holiday' && holidayOf(game.custom)
    court.wears = shows ? { [shows.cosmetic]: true } : saved.cosmetics
    if (to !== 'home') step()
    clearTimeout(settling)
    document.body.classList.toggle('settling', to === 'pause')
    if (to === 'pause') settling = window.setTimeout(settle, 500)
    document.title = to === 'found' ? `${rival!.name} is here · Parallax Duel` : TITLE
    paint(true)
    shape()
    hint()
    legend()
    ticker?.every(pace())
  }
  /** Fill in the screen. An update keeps the button in focus, and leaves alone what has not changed. */
  let painted = ''
  /** How to find a button or a link again once the screen has been filled in anew. */
  const spotOf = (el?: Element | null) => {
    const { do: act, join, week, holiday } = (el as HTMLElement | null)?.dataset ?? {}
    return act ? `[data-do="${act}"]` : week ? `[data-week="${week}"]` : holiday ? `[data-holiday="${holiday}"]` : join ? `[data-join="${join}"]` : el instanceof HTMLAnchorElement ? `[href="${el.getAttribute('href')}"]` : null
  }
  function paint(fresh = false) {
    // The lobby is gone, and there is nothing to ask any more.
    if (leaving && !waiting()) {
      leaving = null
      fresh = true
    }
    document.body.classList.toggle('settings', inSettings)
    showStop()
    const l = bot()
    $('who').innerHTML = inMenu() ? '' : rival ? `${dot(rival.name)}<b>${rival.name}</b> ${rank(rival.session.ranked?.leagues?.foe)}<span id="ping"></span>` : `<i style="--c:${l.color}"></i><b>${l.name}</b> <span>${l.label} AI</span>`
    indicate()
    showTime()
    const sheet = $('sheet')
    const screens: Partial<Record<Mode, () => string>> = { home, versus, code: entering, bots: rivals, custom: rules, weekly: () => weeklyScreen(weekOf(past), games ? (began) => takers((g) => g.week === began).length : null), holiday: celebrating, online: joining, invite: invited, account: joinUp, wait: lobby, found: arrival, lost, pause, over: result }
    const html = (leaving ? parting : inSettings ? settings : screens[mode])?.() ?? ''
    if (!fresh && html === painted) return
    painted = html
    if (fresh) legend()
    const at = fresh ? null : spotOf(document.activeElement)
    // The entry that had the focus, by its place in the list.
    const entries = () => [...sheet.querySelectorAll('.entry')]
    const nth = entries().indexOf(document.activeElement?.closest('.entry')!)
    const typing = document.activeElement?.id === 'code'
    const typed = document.querySelector<HTMLInputElement>('#code')
    const fill = () => { sheet.innerHTML = html }
    if (fresh) details.forget()
    if (!fresh && details.on && entries().length) details.hold(() => (at && sheet.querySelector(at)) || details.card, fill)
    else {
      const top = fresh ? 0 : sheet.scrollTop
      fill()
      details.update()
      sheet.scrollTop = top
    }
    const input = document.querySelector<HTMLInputElement>('#code')
    if (typed && input && !fresh) {
      input.value = typed.value
      if (typing) return input.focus({ preventScroll: true })
    }
    // Whoever is at the buttons above the screen stays there.
    if (!fresh && $('bar').contains(document.activeElement)) return
    // If an entry is gone, the focus goes on from the one that took its place.
    const next = focused() && nth >= 0 ? entries().slice(0, nth + 1).at(-1)?.querySelector('button') : null
    if (html) ((at && sheet.querySelector<HTMLElement>(at)) || next || (sheet.querySelector<HTMLElement>('[data-first]') ?? sheet)).focus(visibly(mode === 'bots' || !fresh))
    else (document.activeElement as HTMLElement | null)?.blur()
  }

  /** The lobby at the top of every screen, always in the same place. Only this one is read out when something changes. */
  let shown = ''
  let said = ''
  function indicate() {
    const link = online?.link
    const starts = mode === 'found'
    const stage: Stage | '' = starts ? 'starting' : !waiting() && !joins() ? (missed ? 'ended' : '') : link!.open ? 'starting' : joins() ? 'connecting' : !link!.foe ? (reached ? 'waiting' : 'offline') : performance.now() - met < 1000 ? 'here' : 'connecting'
    const [title, text] = stage ? stands(stage, current(), link?.foe?.name ?? wanted) : ['', '']
    // On the lobby itself it has nowhere to lead, nor where the reason for the end is on the screen.
    const leads = stage === 'ended' ? mode === 'play' || (inMenu() && mode !== 'lost') : waiting() && (mode !== 'wait' || inSettings)
    if (shown !== (shown = [stage, title, text, leads].join())) {
      const badge = $('search')
      badge.dataset.stage = stage
      badge.querySelector('i')!.innerHTML = stage === 'starting' ? ICON.play : stage && stage !== 'waiting' ? ICON[stage] : ''
      badge.querySelector('button')!.hidden = !leads
      const html = stage && `<b>${title}</b> <span>${text}</span>`
      if (said !== html) $('stands').innerHTML = said = html
      document.body.classList.toggle('waiting', !!stage)
    }
    const time = stage === 'waiting' ? waited() : starts && resting() ? minutes(Math.ceil(online!.duel!.rest * TICK)) : ''
    say($('since'), time)
  }
  /** The lobby that is open, or was the last one. */
  const current = (): Lobby => ({ way, ...hosted, name: ruleOf(hosted)?.name })
  const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  const waited = () => minutes(Math.floor((performance.now() - since) / 1000))
  /** Keep the time spent waiting right. */
  function showTime() {
    const text = waiting() ? waited() : ''
    for (const el of $('sheet').querySelectorAll('time')) say(el, text)
  }
  /** On the screens of a match against a bot: what has become of the search that goes on meanwhile. */
  const still = () => waiting() ? `
      <div class="line"><i class="pulse"></i><p><b>${waits(current())}</b> <time></time><br>${reached ? 'Your match starts by itself.' : 'You’re not connected. It goes on once you are.'}</p>${button('lobby', 'Show lobby')}</div>` : missed ? `
      <div class="line"><p><b>The search has ended.</b> ${missed === 'failed' ? 'Other players can’t be reached right now.' : missed === 'unstarted' ? ENDS[missed].join('. ') : ENDS[missed][1]}</p>${button('research', 'Look again')}</div>` : ''
  const rank = (league?: string) => (league ? `<span class="rank">${star(league)}<span>${league} rank</span></span>` : '')
  const dot = (name: string) => `<i class="dot" style="--c:${colorOf(name)}"></i>`
  /** `key` is what it sets. */
  const choice = (key: string, label: string, now: boolean, about = '', options: [text: string, value: boolean][] = [['On', true], ['Off', false]]) => `
      <div class="choice" role="group" aria-labelledby="set-${key}"${about && ` aria-describedby="${key}-about"`}><span id="set-${key}">${label}</span>${about && `<small id="${key}-about">${about}</small>`}
        <div>${options.map(([text, value]) => `<button data-do="flip:${key}:${value}" aria-pressed="${value === now}">${text}</button>`).join('')}</div>
      </div>`
  const mousy = () => hands.means === 'mouse' || matchMedia('(any-pointer: fine)').matches
  const touchy = () => hands.means === 'touch' || matchMedia('(any-pointer: coarse)').matches
  const KEPT = {
    account: 'Your progress is saved to your account.',
    soon: 'Saving your progress to your account…',
    late: 'Your progress isn’t saved to your account yet. This browser keeps it, and the game keeps trying.',
    browser: 'Your progress is saved in this browser only.',
    nowhere: 'This browser can’t save your progress. It’s lost when you close the page.',
  }
  const settings = () => {
    const touch = touchy()
    // Somebody who signed in elsewhere has an account here too, once it can be reached.
    const where = account === 'away' && keeper.state === 'browser' ? 'late' : keeper.state
    return card('Settings', `${standing()}
      <p class="note">${KEPT[box instanceof Storage || !['browser', 'late'].includes(where) ? where : 'nowhere']}</p>
      ${touch ? choice('stopOnLift', 'When you lift your finger, the paddle', device.stopOnLift, '', [['Keeps going', false], ['Stops', true]]) + choice('burstLeft', 'Boost button', device.burstLeft, '', [['Left', true], ['Right', false]]) : ''}
      ${mousy() ? choice('followMouse', 'Paddle follows the mouse', device.followMouse) : ''}
      ${choice('sound', 'Sound', device.sound)}
      ${choice('heard', 'Play sound in background', device.heard, 'Keeps the sound on while you use another window.')}
      ${choice('limit', 'Limit frame rate in background', device.limit, 'Draws 30 frames a second while you use another window. Saves battery.')}
      ${pad.rumbles ? choice('rumble', 'Controller vibration', device.rumble) : ''}
      ${(Object.keys(COSMETICS) as Cosmetic[]).filter((c) => c in saved.cosmetics).map((c) => choice(c, `${COSMETICS[c].name}. ${COSMETICS[c].about}`, !!saved.cosmetics[c])).join('')}
      ${canMeet && !online ? `<h3>Your name online</h3><p class="name">${dot(saved.name)}<b>${saved.name}</b> ${button('rename', 'New name')}</p>` : ''}
      <h3>Controls</h3>
      <dl class="keys">${controls(touch)}</dl>
      ${mode === 'pause' && online?.duel?.late ? `<p class="ask">${STILL}</p><p id="until"></p>${stay()}` : ''}`)
  }
  /** What the match does while the settings are open. */
  const standing = () => {
    if (mode === 'found') return '<p>Your match starts in <span id="starts"></span> s, and then pauses if the settings are still open.</p>'
    if (mode !== 'pause') return ''
    const duel = online?.duel
    return aside ? `<p class="ask" role="status">The ball is still in play. ${SPENT}</p>` : `<p role="status">${duel?.holder === 1 ? `${rival?.name} paused the match.` : `The match is paused.${duel ? ` ${pausesLeft(duel)}` : ''}`}</p>`
  }
  const SPENT = `You’ve used your ${PAUSES} pauses for this match.`
  const pausesLeft = ({ pauses }: Duel) => `You have ${pauses || 'no'} ${pauses === 1 ? 'pause' : 'pauses'} left in this match.`
  /** Change something of the player's, use it at once and keep it. */
  function set(change: Partial<Saved>) {
    Object.assign(saved, change)
    save()
    court.wears = saved.cosmetics
    paint()
  }
  /** The same for a setting, which only this device keeps. */
  function setDevice(change: Partial<Device>) {
    keepDevice(box, Object.assign(device, change))
    useDevice()
    paint()
  }
  function useDevice() {
    hands.follow(device.followMouse)
    hands.stopOnLift = device.stopOnLift
    document.body.classList.toggle('lefty', device.burstLeft)
    document.body.classList.toggle('unfollowed', !device.followMouse)
    hush()
  }
  function wear(cosmetic: Cosmetic, on: boolean) {
    set({ cosmetics: { ...saved.cosmetics, [cosmetic]: on } })
  }
  /** A choice in the settings was made. */
  function flip(key: string, on: boolean) {
    if (key in COSMETICS) wear(key as Cosmetic, on)
    else setDevice({ [key]: on })
    if (on && key === 'rumble') pad.rumble()
    if (on && key === 'firework') court.celebrate()
  }
  /** Whether somebody has an account that what they do doesn't get to right now. */
  const apart = () => canMeet && (!!keeper.user || account === 'away') && (!reached || account === 'away' || keeper.stuck)
  /** What becomes of their progress then. */
  const trouble = () => box instanceof Storage && keeper.state !== 'nowhere' ? 'Can’t reach your account. Your progress is safe on this device and goes there by itself.' : 'Your progress can’t be saved right now. Keep this page open until your account can be reached.'
  /** The links below the start screen. All of them leave the game or take a connection, so without one that is said in their place. */
  const links = () => canMeet && !reached ? 'You’re not connected. You can still play against AIs, and online play comes back by itself.'
    : `${canMeet ? '<a href="/leaderboard" data-goal="open the leaderboard">Leaderboard</a><button data-do="code" class="link">Enter a code</button>' : ''}${account !== 'out' ? `<a href="${ACCOUNT_PAGE}" data-goal="open your account">Account</a>` : ''}<a href="/" data-goal="open the front page">About</a>`
  /** It waits for the holidays, so that no button jumps. */
  const home = () => holidaysPending() ? '' : `
    <section class="card menu">
      <h1>Parallax Duel</h1>
      <p${keeper.user ? ' class="known"' : ''} role="status">${apart() ? `<small>${trouble()}</small>` : 'One ball, two paddles, first to 7.'}</p>
      <div class="ways">${holidayButtons()}
        <button data-do="versus" data-first>${ICON.versus}<b>Versus</b><small>${canMeet ? 'Ranked, unranked, a friend or an AI' : `${MANY[0].toUpperCase()}${MANY.slice(1)} AI rivals, from ${FIRST} to ${LAST}`}</small></button>
        <button data-do="weekly">${ICON.week}<b>Weekly challenge</b><small>${teaser()}</small></button>
        <button data-do="online">${ICON.custom}<b>Custom</b><small>${canMeet ? 'Join an open game or make your own rules' : 'Make your own rules'}</small></button>
      </div>
      <p class="more" role="status">${links()}</p>
    </section>`
  const SEEN = 'Anybody can see ranked matches. Your name, results and replays can be watched and featured.'
  /** The standard game. */
  const versus = () => {
    const known = account !== 'out'
    return card('Versus', `
      <p>First to 7, by the standard rules.</p>
      <div class="ways plain">
        <button data-do="rank"${known && reached ? ' data-first class="main"' : ''}${off('rank')}><b>Ranked</b><small>${reached ? `Climb the leaderboard${known ? '' : '. Needs an account'}` : NEEDS}</small></button>${opponents(['Unranked', 'Meet the next player online'], !known)}
      </div>${known ? `
      <p class="note">${SEEN}</p>` : ''}`, { kind: 'menu' })
  }
  /** The standard game, whose results are kept. */
  const standard = () => !game.custom && !game.mode
  const rivals = () => card('Choose an AI rival', `
      ${standard() ? '' : `${chips(game)}<p class="note">${{ holiday: 'Holiday', weekly: 'Weekly', custom: 'Custom' }[game.mode ?? 'custom']} matches don’t count in your results.</p>`}
      <div class="ranks">${LEVELS.map((l, i) => {
        const won = saved.won[i], lost = saved.lost[i]
        return `<button data-level="${i}" ${i === saved.level ? 'data-first' : ''} style="--c:${l.color};--s:${12 + i * 3}px"><i></i><b>${l.name} <span>${l.label}</span></b><small>${l.about}</small><em>${won + lost && standard() ? `${won}–${lost}` : ''}</em></button>`
      }).join('')}</div>`, { kind: 'menu' })
  /** The lists that are shown in full. */
  const opened = new Set<string>()
  /** What a game changes about the rules. */
  const chips = (kind: Kind) => {
    const { custom, mode, week } = kind
    const rule = ruleOf(kind)
    const of = mode === 'holiday' ? holidayOf(custom)?.season : `${isPast(week) ? 'Past weekly' : 'Weekly'} challenge`
    return `${mode ? `<span class="chips"><span>${of}</span>${rule && rule.name !== of ? `<span>${rule.name}</span>` : ''}</span>` : ''}${custom ? icons(changesOf(custom)) : ''}`
  }
  const rules = () => card('Create a game', `
      ${intro('The match you see plays by these rules.', 'reset:', 'Reset all', !!form)}
      ${kept('Favorites', shelf.favorites, 'fill', form, !!shelf.recent.length, true)}${kept('Recent', shelf.recent, 'fill', form, !!shelf.favorites.length, true)}${rulesForm(form)}
      <div class="go">
        ${row(canMeet ? button('anybody', 'Create lobby', reached) : '', canMeet && reached ? '' : button('bots', 'Play against AI', true))}${canMeet && !reached ? `<p class="note" role="status">A lobby needs an internet connection.</p>` : ''}
      </div>`, { kind: 'menu rules' })
  /** One line of saved settings, or two if there is no `other` list. */
  const kept = (title: string, texts: string[], does: string, on: string, other: boolean, stars = false) =>
    picks(title, texts, does, customOf(on), other ? 2 : 4, opened.has(`more:${title.toLowerCase()}`), stars ? saved.favorites : undefined)
  const keep = (next: Shelf) => { Object.assign(saved, next); save() }
  function choose(text: string) {
    remember(text)
    game = { ...game, custom: customOf(text) }
  }
  function adopt(text: string) {
    choose(text)
    if (sameCourt(match.custom, game.custom)) match.adjust(game.custom)
    else backdrop(game.custom)
    paint()
  }
  const arrival = () => {
    const { you, foe } = rival!.session.ranked?.leagues ?? {}
    return `
    <section class="found"><h2>Match found</h2>
      <p class="big"><span>${dot(saved.name)}${saved.name}${rank(you)}</span> <small>against</small> <span>${dot(rival!.name)}${rival!.name}${rank(foe)}</span></p>
      ${chips(playing())}${playing().mode ? `<p>${about(played())}</p>` : ''}
      <p>${online?.link.room?.ranked ? 'Your ranked match' : 'Your match'} starts in</p><p id="starts" class="block"></p>
    </section>`
  }
  const celebrating = () => {
    const event = onNow(game.custom)
    return event ? holidayScreen(event, games ? takers((g) => g.mode === 'holiday' && g.custom === game.custom).length : null, saved.cosmetics) : ''
  }
  const linkTo = (code: string) => `${location.origin}/play?join=${code}`
  const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches
  /** Whether the link was copied just now. `false` if the browser would not. */
  let copied: boolean | null = null
  /** Sign-in could not be reached. */
  let shut = false
  /** The connection was lost on the way to a ranked match, so that one doesn’t start by itself any more. */
  let stranded = false
  const joinUp = () => account === 'wait' ? card('Signing you in', '<div class="pulse"></div>') : account === 'away' ? card('Your account is out of reach', `
      <p role="status">${reached ? '' : `${NEEDS}. `}You’re still signed in, and it goes on by itself once your account can be reached again.</p>
      ${row(button('unranked', 'Play unranked instead', true))}`) : card('Climb the leaderboard', `
      <p>Find a match against somebody at your level, win points and earn your star. You need a Stay Put Games account for that. Everything else works without one.</p>
      <p class="note">${SEEN}</p>
      <p class="ask" role="status">${!reached ? `${NEEDS}.` : shut ? 'Sign-in can’t be reached right now. Try again in a minute.' : ''}</p>
      ${row(button('signIn', 'Sign in or create an account', true), button('unranked', 'Play unranked instead'))}`)
  /** Asks before the lobby closes. */
  const parting = () => `
    <section class="card" role="alertdialog" aria-labelledby="leaves" aria-describedby="closes">
      <h2 id="leaves">${leaves(current())}</h2>
      <p id="closes">You’ve been waiting for <time></time>. ${way === 'rank' ? 'Leaving ends the search.' : 'Leaving closes the lobby, and its link and code stop working.'}</p>
      ${row(button('lobby', 'Stay in the lobby', true), button('part', `Leave and ${leaving!.goal}`))}
    </section>`
  /** Where a player waits for another: who is there, who is awaited and who can join. */
  const lobby = () => {
    const { foe = null, widened = false, room } = online?.link ?? {}
    const ranked = way === 'rank'
    const anybody = way === 'host'
    const own = hosted.custom && !hosted.mode
    const code = room?.code
    const awaited = foe ? `${dot(foe.name)}<b>${foe.name}</b><small>Connecting…</small>`
      : `<i class="pulse"></i><b>${ranked ? (widened ? 'Any ranked player' : 'Somebody at your level') : anybody ? 'Any player' : 'Your friend'}</b><small>${!reached ? 'Not connected' : `${ranked || anybody ? 'Looking' : 'Waiting'} <time></time>`}</small>`
    const invite = `
      <div class="choice admit" role="group" aria-labelledby="admit"><span id="admit"><b>Anybody can join</b>${anybody ? (own ? 'Your game is on the list of custom games.' : 'You play whoever is online next.') : 'Only somebody with your link or code can.'}</span>
        <div>${button('admit', 'On', false, ` aria-pressed="${anybody}"`)}${button('only', 'Off', false, ` aria-pressed="${!anybody}"`)}</div></div>
      <h3>Invite a friend</h3>
      <div class="code">${code ? `<b aria-label="Your code: ${[...code].join(' ')}">${code}</b>${button('copy', copied ? 'Link copied' : 'Copy link')}${canShare ? button('share', 'Send link') : ''}` : ''}</div>${copied === false && code ? `<p class="address">${linkTo(code)}</p>` : ''}
      <p class="note">They open the link, or type in the code under “Enter a code”.</p>`
    const title = ranked ? 'Looking for a ranked match' : hosted.mode === 'holiday' ? titleOf(holidayOf(hosted.custom)!) : hosted.mode ? [weekOf(hosted.week)?.name, 'weekly challenge'].filter(Boolean).join(', ') : named(current())
    return card(title, `
      ${own ? '' : `<p>${hosted.mode ? about(ruleOf(hosted)) : 'First to 7, by the standard rules.'}</p>`}${icons(changesOf(hosted.custom))}
      <div class="seats"><p>${dot(saved.name)}<b>${saved.name}</b><small>You</small></p><p${foe ? '' : ' class="empty"'}>${awaited}</p></div>
      ${foe || reached ? '' : '<p class="ask" role="status">You’re not connected, so nobody can join right now. Your lobby goes on by itself once you are.</p>'}
      ${foe ? '' : ranked ? `<p class="note">${widened ? 'Nobody at your level is looking right now, so you’ll play whoever turns up. Losing to somebody much better costs very little.' : SEEN}</p>` : invite}
      ${row(held ? button('resume', 'Back to the match', true) : foe ? '' : button('practice', 'Play an AI while you wait', false, ' class="main"'), button('home', 'Main menu'), button('stop', 'Leave lobby'))}`, { stuck: true })
  }
  /** Taking the place in a game that was picked. */
  const joins = () => !!online && !waiting() && inMenu()
  const joining = () => {
    if (joins()) return card('Joining', `
      <p class="big">${dot(wanted)}${wanted}</p>
      <p>Connecting. This takes a few seconds.</p>
      <div class="pulse"></div>`)
    const open = (games ?? []).filter((g) => g.custom && !g.mode && g.id !== online?.link.room?.id)
    // Their own lobby is there too, but it is not one to join, so it neither counts nor goes by the filter.
    const own = waiting() && hosted.custom && !hosted.mode
    const closed = own && way === 'private' ? 'Only a friend with your link or code can join.' : ''
    const list = open.filter((g) => fits(g.custom, filter))
    if (filtering) return card('Filter games', `
      ${intro('See only the open games that have all of this.', 'clear', 'Clear all', !!filter)}
      ${kept('Favorites', saved.favorites, 'like', filter, false)}${filterForm(filter)}
      <div class="go">${row(button('sifted', games ? `Show ${list.length} game${list.length === 1 ? '' : 's'}` : 'Show games', true))}</div>`, { kind: 'menu rules' })
    const none = !reached ? 'You’re not connected. Open games show up here once you are.' : !listed ? 'The open games can’t be reached. Trying again…' : !games ? 'Looking for open games…' : list.length || filter ? '' : own ? 'Nobody else has a custom game open right now.' : 'Nobody has a custom game open right now. Yours would be the first.'
    const nothing = !none && !list.length
    return card('Custom', `
      <div class="ways">${button('custom', `${ICON.add}<b>Create a game</b><small>Choose the rules, then open it to anybody or a friend</small>`, true)}</div>
      <h3 class="title games">Open games<span role="status">${filter && open.length ? `${list.length} of ${open.length}` : list.length ? `${list.length} to join` : ''}</span><span class="cue">Select one for its details</span></h3>
      ${own ? `<div class="ranks"><div data-card="own" class="game entry own" style="--c:${colorOf(saved.name)};--s:16px"><button data-do="lobby" aria-label="Your lobby: ${namesOf(changesOf(hosted.custom))}. ${closed}"><i></i><b>${saved.name}</b></button><button data-do="lobby" class="act" tabindex="-1">Your lobby</button>${closed && `<p>${closed}</p>`}${icons(changesOf(hosted.custom))}</div></div>` : ''}
      ${filter || open.length ? `<div class="sift">${filter ? '<b>Only games with</b>' : ''}${open.length ? button('filter', `${ICON.filter}${filter ? 'Change' : 'Filter'}`) : ''}${filter ? `${nothing ? '' : button('clear', 'Clear', false, ' class="link"')}<div class="icons">${rowsOf(siftedBy(filter))}</div>` : ''}</div>` : ''}
      <div role="status">${nothing ? `<div class="nothing">${ICON.filter}<b>Sorry, no ${own ? 'other ' : ''}games match your filter</b>${row(button('clear', 'Clear the filter', false, ' class="main"'), button('make', 'Set up a game like this'))}<p>It opens the form with your filter’s settings filled in.</p></div>` : `<p>${none}</p>`}</div>
      <div class="ranks">${list.map((g) => `<div data-card="${g.id}" class="game entry" style="--c:${colorOf(g.name)};--s:16px"><button data-join="${g.id}" aria-label="Join ${g.name}: ${namesOf(changesOf(g.custom))}"><i></i><b>${g.name}</b></button><button data-join="${g.id}" class="act" tabindex="-1" aria-label="Join ${g.name}">Join</button>${icons(changesOf(g.custom))}</div>`).join('')}</div>`, { kind: 'menu' })
  }
  const entering = () => card('<label for="code">Enter a code</label>', `
      <p>Your friend sees it next to their link.</p>
      <form id="enter" novalidate><input id="code" pattern="[${CODE_LETTERS}]{5}" data-first placeholder="Five letters" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><button class="main">Join</button></form>
      <p class="ask" role="status">${wrong}</p>`)
  /** What was wrong with the code that was typed in. */
  let wrong = ''
  async function enter(text: string) {
    const code = toCode(text)
    const found = code ? await findGame(code).catch(() => undefined) : null
    if (mode !== 'code') return
    if (found?.open) return joinGame(found, 'code')
    wrong = !code ? 'A code has five letters.' : found === undefined ? (reached ? 'The game can’t be looked up. Try again in a minute.' : `${NEEDS}. Try again once you have one.`) : found ? 'That game already has two players.' : 'No game has that code right now.'
    paint()
    document.querySelector('.ask')?.scrollIntoView({ block: 'nearest' })
  }
  /** Where a friend's link leads: `null` if nowhere any more, and `undefined` until that is known. */
  let invitation: Invitation | null | undefined
  /** How trying again goes. */
  let retried = ''
  const invited = () => {
    if (!invitation?.open) {
      if (invitation === undefined && !reached) return card('You’re not connected', `
        <p role="status">Your friend’s game needs an internet connection. It opens by itself once you have one.</p>
        ${row(button('retry', 'Try again', true), button('home', 'Main menu'))}<p class="ask" role="status">${retried}</p>`, { stuck: true })
      const [title, text] = invitation ? ['Somebody was faster', `${invitation.name}’s game already has two players.`] : invitation === null ? ['That game is over', 'Your friend has left it. Ask them for a new link.'] : ['Looking for your game', 'This takes a moment.']
      return card(title, `<p role="status">${text}</p>${row(button('home', 'Main menu', false, ' data-first'))}`, { stuck: true })
    }
    const { name, mode, custom, week } = invitation
    return card('You’re invited', `
      <p class="big">${dot(name)}${name}</p><p role="status">wants to play Parallax Duel with you: a paddle duel${mode === 'holiday' ? ` for ${holidayOf(custom)?.season}` : mode ? ` by the rules of ${isPast(week) ? 'a past' : 'the'} weekly challenge` : custom ? ' with custom rules' : ', first to 7'}.</p>${chips(invitation)}
      ${row(button('accept', 'Join the match', true), button('home', 'Main menu'))}${reached ? '' : `<p class="ask" role="status">${NEEDS}.</p>`}
      <h3>Controls</h3><dl class="keys">${controls()}</dl>`, { stuck: true })
  }
  const ENDS: Record<Ending, [string, string]> = {
    gone: ['That game is over', 'The other player has left it.'],
    full: ['Somebody was faster', 'That game already has two players.'],
    account: ['You’re signed out', 'Ranked matches need an account.'],
    past: ['Too long ago', 'Only the challenges of this week and the last 12 can be played.'],
    busy: ['It’s busy', 'Too many players are looking right now. Try again in a minute.'],
    left: ['They left', 'The other player has left the game.'],
    lost: ['Connection lost', 'Nothing has been heard from the other player for a while.'],
    failed: ['Couldn’t connect', 'The two of you couldn’t be connected. Try again, or try another network.'],
    idle: ['You’re no longer connected', 'Nobody asked for a rematch for a while.'],
    lapsed: ['The match has ended', 'It was paused for too long, so nobody wins.'],
    unstarted: ['The match didn’t start', 'It counts for neither of you.'],
    split: ['Different versions', 'The two of you have different versions of the game. Reload the page on both sides.'],
  }
  /** What a ranked match did to this player's place. */
  const verdict = () => {
    const ranked = rival?.session.ranked
    if (!ranked) return ''
    const { counts, verdict } = ranked
    if (verdict?.void) return why === 'unstarted' ? '' : '<p class="verdict" role="status">The match never started for one of you, so it doesn’t count.</p>'
    if (mode === 'lost' && why === 'unstarted' && !verdict) return ''
    const { rating, league, placing } = verdict?.you ?? {}
    const text = !counts ? `This match didn’t count. You two had already met ${MEETINGS} times today.`
      : !verdict ? 'Checking the result…'
      : placing !== undefined ? `Placement match ${PLACEMENT - placing} of ${PLACEMENT}`
      : `<b>${verdict.change < 0 ? '−' : '+'}${Math.abs(verdict.change)}</b> Your rating is ${rating}, ${rank(league)}.`
    const how = mode === 'lost' && counts && verdict ? (verdict.won ? 'You win. ' : 'This counts as a defeat. ') : ''
    return `<p class="verdict" role="status">${how}${text}</p>`
  }
  /** Another game like the last one online. Whoever followed a friend's link or code has none to go on with. */
  const more = () => typeof way === 'string' ? button('another', way === 'private' ? 'Invite a friend' : 'Find another match', true)
    : from === 'online' ? button('online', 'More custom games', true) : ''
  const menu = () => button('home', 'Main menu', !more())
  const lost = () => {
    const known = rival?.session.ranked?.verdict
    // The other player could show that it did start.
    const end = ENDS[why === 'unstarted' && known && !known.void ? 'lost' : why]
    const [title, text] = reached || (why !== 'lost' && why !== 'failed') ? end : ['No connection', 'You’re not connected to the internet right now.']
    return card(why === 'left' && rival ? `${rival.name} left` : title, `<p>${text}</p>${verdict()}${row(more(), menu())}`)
  }
  const STILL = 'Are you still there?'
  const warning = () => (online?.ranked?.counts ? ' Leaving counts as a defeat.' : '')
  const stay = () => row(online?.duel?.canStay ? button('stay', 'I need more time', false, ' class="main"') : '<button aria-disabled="true">No more time left</button>')
  /** What to change about a match against a bot. One step up from there is the other. */
  const change = () => (match.custom && !game.mode ? button('change', 'Change rules') : button('bots', 'Change rival'))
  const pause = () => {
    const duel = online?.duel
    const foe = rival?.name
    if (duel && aside) return card('The ball is still in play', `
      <p>${SPENT}${warning()}</p>
      ${row(button('resume', 'Keep playing', true), button('settings', 'Settings'), button('home', 'Leave'))}`, { stuck: true })
    const theirs = duel?.holder === 1
    return `
    <section class="still"><h2 class="block">Paused</h2>
      <div class="then">${pad.lost ? '<p class="ask">Your controller has disconnected.</p>' : ''}
        ${!duel ? '' : `<p${duel.late ? ` class="ask">${STILL}` : `>${theirs ? `${foe} paused the match.` : asking ? `Waiting for ${foe}. The pause starts once they’re back.` : pausesLeft(duel)}${warning()}`}</p><p id="until"></p>`}
        ${row(button('resume', 'Resume', !theirs, theirs ? ' id="wait"' : ''), duel ? '' : button('again', 'Start over'), button('settings', 'Settings'), button('home', duel ? 'Leave' : 'Main menu'))}${still()}
        ${duel?.late ? stay() : ''}
      </div>
    </section>`
  }
  /** Keep the times on the pause screen right, without replacing a button that is being pressed. */
  function tell() {
    const until = document.getElementById('until')
    const duel = online?.duel
    if (!duel || !until) return
    const own = Math.ceil(duel.ownFor * TICK)
    const end = duel.endsIn === null ? null : Math.ceil(duel.endsIn * TICK)
    say(until, end !== null ? `The match ends in ${minutes(end)}${online?.ranked?.counts ? ', and you both lose' : ''}.` : duel.holder === 1 ? 'A countdown starts before it goes on.' : own ? `${rival?.name} can resume in ${own} s.` : `${rival?.name} can resume now too.`)
    const wait = document.getElementById('wait')
    if (!wait) return
    say(wait, own ? `Resume in ${own} s` : 'Resume')
    wait.setAttribute('aria-disabled', String(!!own))
    wait.classList.toggle('main', !own)
  }
  const result = () => {
    const won = match.winner === 0
    const l = bot()
    const next = LEVELS[facing + 1]
    const foe = rival?.name
    const mine = (Object.keys(SHOTS) as ShotKind[]).filter((k) => shots[k]).map((k) => `<li class="${k}">${SHOTS[k].name} <b>${shots[k]}</b></li>`).join('')
    const title = foe ? (won ? `You beat ${foe}` : `${foe} wins`) : won ? (next ? `You beat ${l.name}` : `You beat the ${LAST}`) : `${l.name} wins`
    const watch = button('replay', 'Watch replay')
    const buttons = rival && (!online || online.ranked) ? [more(), watch, menu()]
      : rival && online ? [button('rematch', online.asked ? 'Waiting for them…' : 'Rematch', true, online.asked ? ' aria-disabled="true"' : ''), way === 'host' ? button('another', 'Find another match') : '', watch, button('home', 'Leave')]
      : [...(won && next ? [button('next', `Face ${next.name}`, true), button('again', 'Rematch')] : [button('again', 'Rematch', true), change()]), watch, button('home', 'Main menu')]
    return card(title, `
      <p class="score">${match.score[0]}<span>:</span>${match.score[1]}</p>
      <ul class="shots">${mine}</ul>
      <p>Longest rally: ${match.best} hits</p>
      ${verdict()}${earned ? prize(earned) : ''}
      ${rival && !rival.session.ranked ? `<p>Matches: you ${rival.wins[0]}, them ${rival.wins[1]}</p><p class="ask" role="status">${!online ? (why === 'idle' ? 'You are no longer connected.' : `${foe} has left.`) : online.invited && !online.asked ? `${foe} wants a rematch.` : ''}</p>` : ''}
      ${row(...buttons)}${still()}`, { stuck: true })
  }

  /** What the pause button can do now, and if nothing, why. */
  let stop = ''
  function showStop() {
    if (mode !== 'found' && mode !== 'play' && mode !== 'pause') return
    const { icon, text, label, blocked } = pausing({ mode, duel: online?.duel, foe: rival?.name, over: ending > 0, aside })
    if (stop === (stop = [icon, text, label].join())) return
    $('stop').innerHTML = `${ICON[icon]}${text && `<span>${text}</span>`}`
    $('stop').setAttribute('aria-label', label)
    $('stop').title = label
    $('stop').setAttribute('aria-disabled', String(blocked))
  }

  /** Whose game was picked. */
  let wanted = ''
  function joinGame({ id, name, custom = '', mode, week }: OpenGame, on: typeof from) {
    part(`join ${name}`, () => {
      wanted = name
      from = on
      goOnline({ join: id }, { custom, mode, week, root: game.root })
      backdrop(custom)
      show('online')
    })
  }
  /** Do something that closes the lobby. If one is open, the player is asked first. */
  function part(goal: string, then: () => void) {
    if (!waiting()) return then()
    leaving = { goal, then, spot: pressed }
    step()
    paint(true)
  }
  /** The last button or link that was used. */
  let pressed: string | null = null
  /** Go to a lobby for the game that was chosen. If one is open already, it stays. */
  function gather(to: 'host' | 'private' | 'rank') {
    const lobby: Lobby = { way: to, ...game, name: ruleOf(game)?.name }
    if (waiting() && alike(current(), lobby)) {
      hosted = { ...hosted, root: game.root }
      if (to === 'host') admit(true)
      return does.lobby()
    }
    part(opens(lobby), () => {
      dropCode()
      goOnline(to, game)
      does.lobby()
    })
  }
  /** Let anybody join the lobby, or only a friend. */
  function admit(anybody: boolean) {
    if (!online || !waiting()) return
    online.link.admit(anybody)
    way = online.way
    paint()
  }
  /** Leave the online game, if there is one. */
  function quit() {
    unfollow()
    stayAwake(false)
    online?.leave()
    online = null
    ticker?.stop()
    ticker = undefined
  }
  /** Keep a phone from locking itself while nobody touches it, such as in a pause. That would end the match. */
  let awake: Promise<WakeLockSentinel | null> | undefined
  function stayAwake(on: boolean) {
    void awake?.then((lock) => lock?.release())
    awake = on ? navigator.wakeLock?.request('screen').catch(() => null) : undefined
  }
  function goOnline(to: Way, asked: Game, tries = 0) {
    const { custom, mode: of, week } = asked
    quit()
    rival = missed = null
    way = to
    hosted = asked
    const what = { ...(custom && { rules: custom }), ...counted(asked, isPast(week)) }
    save()
    if (!tries) since = performance.now()
    if (!tries && typeof to === 'string' && !of) keep(used(saved, custom))
    if (!tries) report('player_searched', { way: typeof to === 'string' ? to : 'join', ...what })
    let found = false
    const session: Session = new Session(saved.name, way, {
      change: () => {
        if (rival?.session === session && (mode === 'over' || mode === 'lost')) return paint()
        if (online !== session) return
        if (session.link.room) hosted = { ...hosted, custom: session.link.room.custom ?? '' }
        // Whoever waits may be looking at something else by now.
        if (waiting()) {
          const { foe } = session.link
          document.title = foe ? `${foe.name} is here · Parallax Duel` : TITLE
          if (foe && !found) {
            met = performance.now()
            void sound.call()
          }
          found = !!foe
        }
        paint()
      },
      begin: () => {
        const { foe } = session.link
        if (online !== session || !foe || !session.duel) return
        rematch = rival?.session === session
        rival = { name: foe.name, wins: session.wins, session, mode: session.link.room?.mode, week: session.link.room?.week }
        stayAwake(true)
        before = session.duel.rest ? match : null
        tape = session.duel.tape
        match = session.duel.shown()
        if (before) ready('found')
        else face()
      },
      end: (reason) => {
        if (online !== session) return
        const { duel } = session
        report('online_ended', { reason, met: !!duel, unfinished: !!duel && duel.live.winner === null, ...what })
        quit()
        if (reason === 'account') {
          shut = true
          return visit('account')
        }
        if (typeof way === 'string' && !duel) {
          // That one came to nothing. There may be others.
          if (tries < 3 && reason !== 'unstarted' && reason !== 'past') return goOnline(way, asked, tries + 1)
          missed = reason
          if (held) return show('pause')
          if (mode !== 'wait' && !(reason === 'unstarted' && inMenu())) return paint()
        }
        why = reason
        // A match that has been played to the end stays on the screen.
        if (rival && (match.winner !== null || mode === 'replay') && !inMenu()) return paint()
        attract()
        show('lost')
      },
    }, { custom, mode: of, week })
    online = session
    paint()
    ticker = clock(() => {
      session.beat()
      // Frames stop while the page is hidden. The match does not.
      if (performance.now() - last > 60) advance(performance.now())
    }, pace())
  }

  /** Whoever waits for somebody to play such a game with, besides this player. */
  const takers = (such: (game: OpenGame) => boolean) => (games ?? []).filter((g) => such(g) && g.id !== online?.link.room?.id)
  let unfollow = () => {}
  /** Keep the list of games up to date for as long as it is on the screen. */
  function look() {
    unfollow()
    unfollow = followGames((found) => {
      listed = !!found
      games = found && found.filter((g) => isName(g.name))
      paint()
    })
  }

  function begin(level: number, again = false) {
    rival = null
    rematch = again
    saved.level = facing = level
    save()
    const s = seed()
    tape = new Tape(s, { custom: game.custom })
    match = tape.start()
    bots = [new Bot(LEVELS[level], 1, seed())]
    court.dress(YOU, hue(level))
    ready()
  }
  /** Go to the court where the online match is played. */
  function face() {
    const { ranked } = rival!.session
    const [mine, theirs] = paddles({ name: saved.name, league: ranked?.leagues?.you }, { name: rival!.name, league: ranked?.leagues?.foe })
    court.dress(light(mine), light(theirs), !!ranked)
    if (before) {
      before = null
      court.clear()
      show('play')
    } else ready()
  }
  /** The match and its tape are set: start. */
  function ready(to: Mode = 'play') {
    at = 0
    if (to === 'play') court.clear()
    hands.rest()
    shots = {}
    boosts = 0
    ending = 0
    reward = playing().mode === 'holiday' ? earns(match.custom) : undefined
    older = isPast(playing().week)
    earned = null
    ask = holder = null
    asking = staying = aside = ended = late = false
    searching = !rival && waiting()
    if (!playing().mode) keep(used(saved, tape.setup.custom ?? ''))
    report('match_started', { ...kind(), rematch })
    show(to)
  }
  function rewatch() {
    match = tape.start()
    at = 0
    speed = 1
    $('speed').textContent = '1×'
    court.clear()
    report('replay_watched', kind())
    show('replay')
  }
  /** Back to the result, with the match as it ended. */
  function leave() {
    wind(() => true)
    show('over')
  }
  /** Go on in the replay without showing it. */
  function wind(on: () => boolean) {
    while (at < tape.inputs.length && on()) match.step(...tape.inputs[at++])
    match.events.length = 0
    court.clear()
  }

  /** Pause, or open the same screen while the match goes on if this player has no pause to take. */
  function hold() {
    // The last point was just played, and the result comes by itself.
    if (ending > 0) return step()
    const duel = online?.duel
    aside = !!duel && !duel.canPause
    if (duel && !aside) {
      ask = 'pause'
      asking = true
    }
    show('pause')
  }
  /** Show what has become of the pause in an online match. */
  function follow(duel: Duel) {
    if (asking || duel.lapsed) return
    const was = holder
    holder = duel.holder
    if (match.winner !== null) return
    if (was !== holder) {
      ended = was === 0 && holder === null && ask === 'pause'
      // A pause that somebody else ended is not taken again.
      if (was === 0 || ask === 'resume') ask = null
    }
    if (holder === 1) aside = false
    if (mode === 'play' && holder === 1) show('pause')
    else if (mode === 'pause' && holder === null && !aside) {
      ask = null
      show('play')
    } else if (mode === 'pause') {
      paint()
      if (duel.late && !late) {
        // They may be looking at something else.
        sound.chime(5, 4, 0.5)
        document.title = `${STILL} · Parallax Duel`
      } else if (late && !duel.late) document.title = TITLE
    }
    late = duel.late
  }
  /** The online match is on the screen but at rest. */
  const resting = () => inMatch() && !!online?.duel?.rest
  /** Count down to when it goes on. */
  function count() {
    const text = mode !== 'pause' && resting() ? `${Math.ceil(online!.duel!.rest * TICK)}` : ''
    const el = document.getElementById('starts') ?? $('count')
    if (el.textContent === text) return
    el.textContent = text
    if (text) sound.note(3 - Number(text), { vol: 0.4, dur: 0.6 })
  }

  /** The screen on which the game was chosen. Without online play, the start screen leads straight to the AIs. */
  const hub = ({ root, week, custom } = game) => (root === 'weekly' ? openWeek(week) : root === 'holiday' ? openHoliday(custom) : does[root === 'versus' && !canMeet ? 'home' : root]())
  /** The screen of the past week that began then, or of this week. */
  function openWeek(began?: number) {
    past = isPast(began) ? began : undefined
    const found = weekOf(past) ?? thisWeek()
    visit('weekly', { custom: found?.custom, mode: 'weekly', week: found?.began })
  }
  /** The screen of the holiday with these rules, or the start screen if it isn’t on. */
  function openHoliday(rules: string) {
    if (onNow(rules)) visit('holiday', { custom: rules, mode: 'holiday' })
    else does.home()
  }
  /** One step up from an online game: to where it was started. */
  const whence = () => (typeof way === 'object' ? does[from]() : hub(hosted))
  /** The screens outside of the menus, and `lost`, have said why the search ended. */
  const notice = () => { if (!inMenu() || mode === 'lost') missed = null }
  /** Go to a menu, with bots playing by its rules behind it. A search goes on. The menus of a week, of a holiday and of custom games say who is waiting for a player. */
  function visit(to: Mode, { custom = '', mode: of, week }: Kind = {}) {
    if (!waiting()) quit()
    rival = null
    notice()
    game = { custom, mode: of, week, root: of ?? (to === 'custom' ? to : 'versus') }
    games = null
    backdrop(custom)
    show(to)
    if (canMeet && (of || to === 'online')) look()
  }

  /** One screen back. */
  function goBack() {
    if (leaving) {
      const { spot } = leaving
      leaving = null
      if (mode !== 'home') step()
      paint(true)
      if (spot) $('sheet').querySelector<HTMLElement>(spot)?.focus()
    } else if (inSettings) {
      inSettings = false
      if (holder === 1) ask = null
      if (mode !== 'home') step()
      paint(true)
    } else if (filtering && mode === 'online' && !joins()) does.sifted()
    else if (mode === 'found') step()
    else if (mode === 'play') hold()
    else if (mode === 'replay') leave()
    else if (!rival && (mode === 'pause' || mode === 'over')) {
      if (waiting() && mode === 'over') does.lobby()
      else {
        const was = meanwhile
        does.bots()
        meanwhile = was
      }
    } else if (mode === 'bots') {
      if (meanwhile && waiting()) does.lobby()
      else hub()
    }
    else if (held) show('pause')
    else if (mode === 'wait') whence()
    else if (mode === 'pause') does.resume()
    else if (mode === 'lost' || mode === 'over' || joins()) whence()
    else if (mode === 'custom' && canMeet) does.online()
    else if (mode === 'account') does.versus()
    else if (mode === 'weekly' && past !== undefined) {
      const spot = `[data-week="${past}"]`
      does.weekly()
      const button = $('sheet').querySelector<HTMLElement>(spot)
      button?.focus()
      details.choose(button?.parentElement)
    }
    else if (mode !== 'home') does.home()
  }

  const does: Record<string, () => void> = {
    resume: () => {
      const duel = online?.duel
      ask = null
      if (duel?.holder !== 1) return show('play')
      // It is the other player's pause.
      if (!duel.ownFor) ask = 'resume'
      if (inSettings) {
        inSettings = false
        paint(true)
      }
      step()
    },
    again: () => { const again = mode === 'over'; begin(facing, again) },
    next: () => begin(facing + 1),
    back: goBack,
    home: () => visit('home'),
    versus: () => { if (canMeet) visit('versus'); else { visit('home'); does.bots() } },
    code: () => { wrong = ''; visit('code') },
    bots: () => { meanwhile = false; if (!waiting()) quit(); rival = null; backdrop(game.custom); show('bots') },
    practice: () => { game = hosted; does.bots(); meanwhile = true },
    /** By the last rules that were chosen there, those of the last match, or what no open game has. */
    custom: () => { shelf = { favorites: saved.favorites, recent: saved.recent }; visit('custom', { custom: customOf(form) }) },
    change: () => { remember(match.custom); does.custom() },
    make: () => { remember(madeOf(filter)); does.custom() },
    filter: () => { filtering = true; step(); paint(true) },
    sifted: () => { filtering = false; step(); paint(true); focusOn('filter'); document.querySelector('.nothing')?.scrollIntoView({ block: 'nearest' }) },
    clear: () => { filter = ''; paint(); if (!filtering) focusOn('filter') },
    weekly: () => openWeek(),
    anybody: () => gather('host'),
    unranked: () => { visit('versus'); gather('host') },
    friend: () => gather('private'),
    admit: () => admit(true),
    only: () => admit(false),
    another: () => { game = hosted; does[way === 'rank' ? 'rank' : way === 'private' ? 'friend' : 'anybody']() },
    research: () => { game = { ...game, root: hosted.root }; goOnline(way, hosted) },
    accept: () => { if (invitation) joinGame(invitation, 'home') },
    copy: () => {
      const code = online?.link.room?.code
      if (!code) return
      navigator.clipboard.writeText(linkTo(code)).then(() => { copied = true }, () => { copied = false }).then(() => paint())
      setTimeout(() => { if (copied) { copied = null; paint() } }, 2500)
    },
    share: () => {
      const code = online?.link.room?.code
      if (code) void navigator.share({ title: 'Parallax Duel', text: 'Play me at Parallax Duel!', url: linkTo(code) }).catch(() => {})
    },
    lobby: () => {
      if (!waiting()) {
        if (!missed || !inMenu()) return hold()
        why = missed
        return show('lost')
      }
      held = mode === 'play' || mode === 'pause'
      if (!held) backdrop(hosted.custom)
      show('wait')
    },
    part: () => {
      const { then } = leaving!
      leaving = null
      then()
    },
    stop: () => { quit(); if (held) show('pause'); else if (mode === 'wait') whence(); else paint() },
    online: () => { if (!canMeet) return does.custom(); filtering = false; visit('online') },
    rank: () => {
      shut = false
      stranded = !reached
      visit(account === 'in' ? 'versus' : 'account')
      if (account === 'in') gather('rank')
    },
    signIn: () => part('sign in', () => {
      quit()
      // The page may load again on the way, and then goes on from here.
      history.replaceState(history.state, '', '?ranked')
      shut = stranded = false
      paint(true)
      signIn().catch(() => { shut = true }).then(() => paint())
    }),
    stay: () => { staying = true },
    settings: () => {
      if (mode === 'play' && ending > 0) {
        ending = 0
        show('over')
      } else if (mode === 'play') hold()
      if (holder === 1) ask = 'pause'
      inSettings = true
      leaving = null
      step()
      paint(true)
    },
    retry: () => {
      retried = 'Trying…'
      paint()
      void check().then((ok) => { retried = ok ? '' : 'Still no connection.'; paint() })
    },
    rename: () => { saved.name = randomName(); save(); paint() },
    rematch: () => { if (!online?.asked) online?.again() },
    replay: rewatch,
    leave,
    speed: () => { speed = speed === 4 ? 1 : speed * 2; $('speed').textContent = `${speed}×` },
    skip: () => {
      const points = () => match.score[0] + match.score[1]
      const n = points()
      wind(() => points() === n)
    },
  }
  const focusOn = (act: string) => $('sheet').querySelector<HTMLElement>(`[data-do="${act}"]`)?.focus(visibly())
  /** A button about one choice or one setting, which its name has after a colon. */
  function turn(act: string) {
    const what = act.slice(0, act.indexOf(':'))
    const which = act.slice(what.length + 1)
    if (what === 'fill') return adopt(which)
    if (what === 'flip') return flip(which.split(':')[0], which.endsWith(':true'))
    if (what === 'star') keep(starred(shelf, saved, which))
    else if (what === 'more') { if (!opened.delete(act)) opened.add(act) }
    else if (what === 'like') filter = customOf(filter) === which ? '' : which
    else if (what === 'want') filter = sift(filter, ...(which.split(':') as [Option, string]))
    else return adopt(press(act, form))
    paint()
  }
  $('ui').addEventListener('click', (e) => {
    const link = (e.target as Element).closest('a')
    const b = (e.target as Element).closest('button')
    pressed = spotOf(link ?? b)
    if (stopped(b?.dataset.do)) return
    if (link && waiting() && !(e.ctrlKey || e.metaKey || e.shiftKey)) {
      e.preventDefault()
      part(link.dataset.goal!, () => { quit(); location.assign(link.href) })
    }
    if (!b) return
    // While the details are on, pressing a card selects it, and only a saved game does more. A click of a key or a controller has no `detail`, and their focus has selected the card already.
    if (details.on && e.detail && b.matches('.entry > :first-child')) {
      details.choose(b.parentElement)
      details.show(b)
      if (!b.closest('.kept')) return
    }
    if (b.dataset.level) begin(+b.dataset.level)
    else if (b.dataset.join) { const found = games?.find((g) => g.id === b.dataset.join); if (found) joinGame(found, 'online') }
    else if (b.dataset.week) openWeek(+b.dataset.week)
    else if (b.dataset.holiday) openHoliday(HOLIDAYS.find(({ id }) => id === b.dataset.holiday)!.custom)
    else if (b.dataset.do?.includes(':')) turn(b.dataset.do)
    else if (b.dataset.do) does[b.dataset.do]()
  })
  // With keys or a controller, whatever has the focus is selected. With a pointer, a card stays selected until another one is pressed.
  $('sheet').addEventListener('focusin', ({ target }) => { if (focused()) details.choose((target as Element).closest<HTMLElement>('.entry')) })
  // The focus stays where it is.
  $('details').addEventListener('mousedown', (e) => e.preventDefault())
  $('details').addEventListener('click', () => details.toggle())
  new ResizeObserver(() => details.update()).observe($('sheet'))
  addEventListener('resize', () => $('sheet').removeAttribute('style'))
  $('ui').addEventListener('input', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || target.type !== 'range') return
    choose(slide(target, form))
    match.adjust(game.custom)
    for (const b of $('sheet').querySelectorAll<HTMLElement>('[data-do^="fill:"]')) b.setAttribute('aria-pressed', String(b.dataset.do === `fill:${game.custom}`))
    painted = rules()
  })
  $('ui').addEventListener('submit', (e) => {
    e.preventDefault()
    pressed = '#code'
    void enter($<HTMLInputElement>('code').value)
  })
  $('stop').onclick = () => { if (mode === 'play') hold(); else if (mode === 'pause') does.resume(); $('stop').blur() }
  $('boost').addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode === 'play') hands.boost() })
  const hush = () => {
    sound.turn(device.sound)
    $('mute').innerHTML = device.sound ? ICON.sound : ICON.mute
    $('mute').setAttribute('aria-label', device.sound ? 'Mute' : 'Unmute')
    $('mute').title = `${device.sound ? 'Mute' : 'Unmute'} (M)`
  }
  $('gear').onclick = () => (inSettings ? goBack : does.settings)()
  $('mute').onclick = () => { setDevice({ sound: !device.sound }); $('mute').blur() }

  const WAYS: Record<string, Step> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }
  const escape = () => { if (mode === 'pause' && !inSettings) does.resume(); else goBack() }
  addEventListener('keydown', (e) => {
    const shared = sharedKey(e)
    if (shared === 'mute') return $('mute').click()
    if (shared === 'menu') return (atHome() ? does.settings : escape)()
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLInputElement && !['ArrowUp', 'ArrowDown', ...(e.target.type === 'range' ? ['KeyI'] : [])].includes(e.code))) return
    if (e.code === 'KeyI' && mode !== 'play' && !e.repeat) return details.toggle()
    if (mode === 'play') {
      if (hands.key(e.code, true, e.repeat)) e.preventDefault()
      return
    }
    // In menus these keys do what the d-pad of a controller does.
    const way = WAYS[e.code]
    if (!way) return
    pad.focus.go(way)
    e.preventDefault()
  })
  addEventListener('popstate', () => { if (!history.state?.inside) goBack() })
  addEventListener('keyup', (e) => hands.key(e.code, false))

  /** What to say to somebody who is new, one thing at a time, each until they have done it. */
  const LESSONS: { id: string; when: () => boolean; done: () => boolean; say: string | Record<Means, string> }[] = [
    { id: 'move', when: () => true, done: () => total() >= 2, say: { mouse: 'Move the mouse to meet the ball.', touch: 'Drag anywhere to meet the ball.', keys: 'Hold an arrow key to meet the ball.', pad: 'Push the left stick to meet the ball.' } },
    { id: 'mote', when: () => match.motes.some((m) => m.age > -1), done: () => seen, say: 'Send the ball through the light for a power-up.' },
    { id: 'spin', when: () => true, done: () => total() - (shots.set ?? 0) >= 2, say: 'Keep moving as you hit the ball and it bends.' },
    { id: 'burst', when: () => match.p[0].charge >= 1, done: () => boosts >= 2, say: { mouse: 'Move and click just as the ball arrives. A boost makes the shot stronger.', touch: 'Tap Boost just as the ball arrives. It makes the shot stronger.', keys: 'Move and press Space just as the ball arrives. A boost makes the shot stronger.', pad: 'Move and press the bottom button or a shoulder button just as the ball arrives. A boost makes the shot stronger.' } },
    { id: 'rest', when: () => match.p[0].tired, done: () => false, say: 'You’re out of breath. Stand still to recover.' },
  ]
  let seen = false
  const total = () => Object.values(shots).reduce((a, b) => a + b, 0)
  function lesson() {
    const means = hands.means === 'mouse' && !device.followMouse ? 'keys' : hands.means
    const words = ({ say }: (typeof LESSONS)[number]) => (typeof say === 'string' ? say : say[means])
    const tired = LESSONS[4]
    if (tired.when()) return words(tired)
    for (const l of LESSONS) {
      if (saved.taught.includes(l.id)) continue
      if (l.done()) {
        saved.taught.push(l.id)
        save()
      } else if (l.when()) return words(l)
    }
    return ''
  }
  function advice() {
    if (mode !== 'play') return ''
    const duel = online?.duel
    const foe = online?.link.foe?.name
    if (resting() && !duel?.stuck) return ended ? `${rival?.name} resumed. Get ready…` : 'Get ready…'
    if (duel && match.winner === null) {
      if (duel.stuck) return `Waiting for ${foe}…`
      if (match.tick < 170) return `You play ${foe}. First to ${match.target}.${playing().mode ? ` ${about(played())}` : match.custom ? ' Custom rules.' : ''}${online?.ranked?.counts ? ' This one is ranked.' : ''}`
    }
    if (match.tick < 240 && playing().mode) return about(played())
    if (match.tick < 240 && waiting()) return `Play ${bot().name} until ${way === 'private' ? 'your friend is here' : 'somebody is found'}.`
    return match.winner === null ? lesson() : ''
  }
  const hint = () => say($('hint'), advice())

  /** The part of the screen that the court may fill. */
  function shape() {
    gfx.resize()
    const { w, h } = gfx
    const touch = hands.means === 'touch' && (mode === 'play' || mode === 'pause')
    document.body.classList.toggle('touch', touch)
    if (inMenu()) {
      // The menu is beside the court, or below it on a tall screen.
      const { right, top } = $('sheet').getBoundingClientRect()
      gfx.free = right < w ? { left: right, top: 52, right: w, bottom: h - 52 } : { left: 0, top: 52, right: w, bottom: top }
      return
    }
    const upright = h > w
    const aside = touch && !upright ? 104 : 0
    gfx.free = { left: device.burstLeft ? aside : 0, top: 52, right: w - (device.burstLeft ? 0 : aside), bottom: h - (touch && upright ? 128 : 44) }
  }

  /** One tick of whatever is going on. */
  function tick() {
    if (inMenu()) {
      match.step(bots[0].think(match), bots[1].think(match))
      if (match.winner !== null) attract(match.custom)
    } else if (online?.duel && inMatch()) {
      const { duel } = online
      const me = duel.live.p[0]
      if (!duel.stuck) {
        duel.step(mode === 'play' ? hands.read(duel.live) : { to: Math.round(me.y * 1000), boost: false }, staying ? 'stay' : ask)
        asking = staying = false
      }
      return heed(duel.events())
    } else if (mode === 'play' && !rival) {
      const b = bots[0].think(match)
      tape.record(match, hands.read(match), b)
    } else if (mode === 'replay') {
      if (at < tape.inputs.length) match.step(...tape.inputs[at++])
    } else return
    heed(match.events.splice(0))
  }
  function heed(events: MatchEvent[]) {
    if (!events.length) return
    if (mode === 'play' || mode === 'pause') note(events)
    court.hear(match, events, inMenu())
  }
  function note(events: MatchEvent[]) {
    for (const e of events) {
      if (e.type === 'hit' && !e.who) {
        shots[e.kind] = (shots[e.kind] ?? 0) + 1
        if (mode === 'play' && device.rumble) pad.rumble()
      }
      if (e.type === 'boost' && !e.who) boosts++
      if (e.type === 'mote') seen = true
      if (e.type === 'over') {
        if (online?.duel) online.wins[e.who]++
        else if (!match.custom && !game.mode) (e.who ? saved.lost : saved.won)[facing]++
        if (reward && !(reward in saved.cosmetics)) wear((earned = reward), true)
        save()
        const { score, tick, best } = online?.duel?.live ?? match
        report('match_over', { ...kind(), won: !e.who, score: score[0], score_against: score[1], seconds: Math.round(tick * TICK), longest_rally: best, bursts: boosts, ...Object.fromEntries(Object.entries(shots).map(([shot, n]) => [`shots_${shot}`, n])) })
        ending = 1.1
        if (!e.who) sound.chime(4, 7, 0.45)
      }
    }
  }

  /** How long the other player's moves take to get here and back. */
  function lag() {
    const el = document.getElementById('ping')
    if (!el || !online) return
    const { ping, path } = online.link
    const text = ping === null ? '' : `${Math.round(ping)} ms${innerWidth > 520 ? ` · ${path ?? 'Direct'}` : ''}`
    say(el, text)
    el.className = ping === null || ping < 80 ? '' : ping < 160 ? 'so' : 'bad'
  }

  let last = performance.now()
  let slow = 0
  /** Play on to `now`. */
  function advance(now: number) {
    const dt = Math.min(online?.duel ? 0.25 : 0.1, Math.max(0, now - last) / 1000)
    last = now
    online?.beat()
    const duel = inMatch() ? online?.duel : null
    acc += going() ? dt * (mode === 'replay' ? speed : duel?.pace ?? 1) : 0
    const mark = mode
    while (acc >= TICK && mode === mark) {
      acc -= TICK
      tick()
    }
    if (duel && online?.duel === duel) {
      heed(duel.events())
      match = duel.shown()
      follow(duel)
      if (mode === 'found' && !duel.rest) {
        const open = inSettings
        face()
        if (open) does.settings()
      }
    }
    count()
    indicate()
    showTime()
    showStop()
    if (mode === 'pause') tell()
    if (ending > 0 && (ending -= dt) <= 0 && (mode === 'play' || mode === 'pause')) show('over')
    if (mode === 'replay' && !inSettings && at >= tape.inputs.length && (ending = ending > 0 ? ending : 1.2) - dt <= 0) show('over')
    return dt
  }
  const going = () => mode !== 'over' && !held && !(mode === 'replay' && inSettings) && (mode !== 'pause' || !!online?.duel)
  /** Behind a menu, a fast screen can do with fewer frames. */
  const loop = openLoop((now, draws) => {
    pad.poll(now)
    const dt = advance(now)
    if (going()) hint()
    lag()
    // A computer that cannot keep up gets a softer picture instead of a slower game.
    slow = dt > 1 / 38 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 60 && gfx.quality > 0.5) {
      gfx.quality -= 0.25
      slow = 0
    }
    const k = match.winner !== null || resting() ? 1 : Math.min(1, acc / TICK)
    court.update(before ?? match, k, going() && !resting() ? dt : 0)
    if (document.body.classList.contains('touch')) {
      const [{ charge }, { boosts }] = [match.p[0], match.terms]
      $('boost').style.setProperty('--k', String(charge / boosts))
      $('boost').style.setProperty('--n', String(boosts))
      $('boost').dataset.stored = boosts > 1 ? `${Math.floor(charge)}` : ''
    }
    // Everything but the picture goes on at the full rate.
    if (!draws) return
    shape()
    court.cursor = mode === 'play' && hands.means === 'mouse' ? hands.target : null
    gfx.begin(now / 1000)
    court.draw(before ?? match, k, held || ['over', 'pause', 'found'].includes(mode) ? 0.35 : inMenu() ? 0.85 : 1)
    gfx.end()
  }, { full: () => !inMenu(), limit: () => device.limit })

  useDevice()
  set({})
  // Another page of the game has changed a setting.
  addEventListener('storage', ({ key }) => {
    if (key !== DEVICE) return
    Object.assign(device, deviceOf(box))
    useDevice()
    paint()
  })
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, () => sound.unlock(), true)
  const away = () => {
    // An online match stops only for a pause.
    if (online?.duel) return
    if (mode === 'play' && match.winner === null) show('pause')
  }
  addEventListener('blur', away)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keeper.away()
      return away()
    }
    keeper.back()
    // The browser lets the phone lock again whenever the page is hidden.
    if (online?.duel) stayAwake(true)
  })
  $('view').addEventListener('webglcontextlost', (e) => e.preventDefault())
  $('view').addEventListener('webglcontextrestored', () => location.reload())
  const address = location.search
  const asked = new URLSearchParams(address)
  if (asked.has('dev')) void mayDevelop().then((may) => may && Object.assign(window, { op: { get match() { return match }, get tape() { return tape }, get mode() { return mode }, get online() { return online }, court, gfx, begin } }))

  reportLeaving(() => ({ screen: mode }))
  attract()
  show('home')
  if (canMeet) {
    news.on = () => {
      const { wears } = court
      set({})
      // The screen of a holiday goes on showing what it earns.
      if (mode === 'holiday') court.wears = wears
    }
    news.told = () => { if (inSettings || mode === 'home') paint() }
    news.left = () => { if (mode === 'custom') adopt(''); else remember('') }
    addEventListener('storage', ({ key }) => {
      keeper.changed(key)
      if (keeper.user) lookAgain()
    })
    addEventListener('online', () => keeper.back())
    followReach(() => {
      stranded ||= !reached
      paint()
    })
    void followAccount(() => {
      keeper.ready(account === 'in')
      if (mode === 'account' && account === 'in') does[stranded ? 'versus' : 'rank']()
      else paint()
    }, (user) => keeper.as(user), !!keeper.user)
    // From the leaderboard, or back from signing in.
    if (asked.has('ranked')) {
      tidy()
      does.rank()
    }
  }
  /** The day on which the week began that the address asks for. It may take a moment until that week is known. */
  let wanting = asked.get('weekly')
  if (wanting !== null) {
    tidy()
    does.weekly()
  }
  const seek = () => {
    const found = pastWeeks().find((one) => dayOf(one) === wanting)
    if (found) openWeek(found.began)
    if (found || mode !== 'weekly') wanting = null
    return !!found
  }
  seek()
  void followWeeks(() => {
    if (wanting && seek()) return
    // The week on the screen may have ended, or have other rules now.
    const found = weekOf(past) ?? thisWeek()
    if (mode === 'weekly' && (game.week !== found?.began || game.custom !== (found?.custom ?? ''))) openWeek(past)
    else paint()
  })
  /** The holiday that the address asks for, until the schedule has said whether it is on. */
  let hoped = asked.get('holiday')
  void followHolidays((sure) => {
    const event = holidaysOn().find(({ id }) => id === hoped)
    if (event || sure) hoped = null
    if (event && mode === 'home') openHoliday(event.custom)
    else if (mode === 'holiday' && !onNow(game.custom)) does.home()
    else paint()
  })
  // Rules to try. It is a custom game like any other.
  const tried = asked.get('custom')
  if (tried !== null) {
    tidy()
    remember(madeOf(tried))
    does.custom()
  }
  const code = canMeet && toCode(address)
  if (code) {
    // The address keeps the code while the invitation is open, for whoever opens it in another browser from here.
    history.replaceState(null, '', location.pathname)
    history.pushState({ inside: true }, '', `?join=${code}`)
    show('invite')
    unfollow = followInvitation(code, (game) => {
      invitation = game
      if (!online) paint()
    })
  }
  loop.wake()
}
start()

import '../moved'
import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces'
import { Sound } from '../audio/sound'
import { Gfx, type RGB } from '../gfx/gfx'
import { Bot, LEVELS, PARTNER } from '../core/bots'
import { COSMETICS, earns, eventOn, type Cosmetic } from '../core/calendar'
import { challengeOf, levelOf, pointsOf } from '../core/challenge'
import { customOf, describe, moot, OPTIONS, readOptions, TOGETHER, writeOptions, type Option } from '../core/custom'
import { DAILY, type Rule } from '../core/daily'
import { kindOf, report, reportLeaving } from '../core/report'
import { MEETINGS, PLACEMENT } from '../core/rank'
import { Match, MOTES, SHOTS, Tape, TICK, type MatchEvent, type ShotKind } from '../core/sim'
import { TWISTS } from '../core/twists'
import { clock } from '../net/clock'
import { PAUSES, type Ask, type Duel } from '../net/duel'
import { account, ACCOUNT_PAGE, followAccount, mayDevelop, signIn } from '../net/account'
import { canMeet, dropCode, findGame, followGames, followInvitation } from '../net/lobby'
import { colorOf, isName, randomName } from '../net/names'
import { star } from '../star'
import { toCode, type GameMode, type Invitation, type OpenGame, type Way } from '../net/room'
import { Session, type Ending } from '../net/session'
import { challengePause, challengeResult, challengeScreen, finishTry, shareResult, teaser, today, triedOn, turnDay, useTry, type Challenge } from './challenge'
import { Court, YOU } from './court'
import { banner, eventNote, eventsPage, prize } from './events'
import { aboutRule, dailyNote, nextRule, ruleScreen, todaysRule } from './daily'
import { Hands, type Means } from './hands'
import { paddles } from './paddles'
import { intro, isTogether, keep, noBest, outcome, type Best } from './together'
import './style.css'

/** `home` leads to the bots, to the list of games `online`, to `custom` games, to the daily `challenge`, to the `daily` rule, to an `event` that is a game of its own and to playing `together`. `events` shows what can be earned. `invite` is where a friend's link leads. `account` asks to sign in. `wait` is for an opponent. `found` counts down to an online match. `lost` is an online game that has come to an end. */
type Mode = 'home' | 'bots' | 'custom' | 'challenge' | 'daily' | 'event' | 'together' | 'events' | 'online' | 'invite' | 'account' | 'wait' | 'lost' | 'found' | 'play' | 'pause' | 'over' | 'replay'
const MENUS: Mode[] = ['home', 'bots', 'custom', 'challenge', 'daily', 'event', 'together', 'events', 'online', 'invite', 'account', 'wait', 'lost']
/** `cosmetics` holds the ones that were earned, and whether each is turned on. */
interface Saved { name: string; won: number[]; lost: number[]; level: number; sound: boolean; stopOnLift: boolean; burstLeft: boolean; taught: string[]; custom: string; cosmetics: Partial<Record<Cosmetic, boolean>>; together: Best }

const TITLE = 'Opposition · Play the demo'
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const blank = (): Saved => ({ name: randomName(), won: LEVELS.map(() => 0), lost: LEVELS.map(() => 0), level: 0, sound: true, stopOnLift: false, burstLeft: false, taught: [], custom: '', cosmetics: {}, together: noBest() })
const saved: Saved = (() => {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem('opposition') ?? '{}') } } catch { return blank() }
})()
if (!isName(saved.name)) saved.name = randomName()
const save = () => { try { localStorage.setItem('opposition', JSON.stringify(saved)) } catch { /* A private window forgets. */ } }
/** The renderer works in linear light. */
const light = (hex: string): RGB => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as unknown as RGB

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>',
  bot: '<svg viewBox="0 0 24 24"><path d="M5 9h14v10H5zM12 9V5M9 13.500v1.500M15 13.500v1.500M2.500 12.500v3M21.500 12.500v3"/><circle cx="12" cy="4" r="1"/></svg>',
  online: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M8 8a5.700 5.700 0 0 0 0 8M16 8a5.700 5.700 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/></svg>',
  rank: '<svg viewBox="0 0 24 24"><path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v5M8 20h8"/></svg>',
  together: '<svg viewBox="0 0 24 24"><path d="M4 7v10M20 7v10M7.500 14.500a6 6 0 0 0 9 0M7.500 9.500a6 6 0 0 1 9 0"/></svg>',
  custom: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/></svg>',
  day: '<svg viewBox="0 0 24 24"><path d="M4 6h16v14H4zM4 10.500h16M8.500 3.500V6M15.500 3.500V6"/><circle cx="12" cy="15.200" r="1.600"/></svg>',
  rule: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M8.600 14.200C5 16.500 2.600 17.800 2.200 17c-.7-1.200 4-4.700 9-7.300s10.100-4 10.600-2.700c.4 1-2.200 3.200-6 5.500"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M18.4 10.3L21.2 10.5L21.2 13.5L18.4 13.7L17.7 15.3L19.5 17.5L17.5 19.5L15.3 17.7L13.7 18.4L13.5 21.2L10.5 21.2L10.3 18.4L8.7 17.7L6.5 19.5L4.5 17.5L6.3 15.3L5.6 13.7L2.8 13.5L2.8 10.5L5.6 10.3L6.3 8.7L4.5 6.5L6.5 4.5L8.7 6.3L10.3 5.6L10.5 2.8L13.5 2.8L13.7 5.6L15.3 6.3L17.5 4.5L19.5 6.5L17.7 8.7z"/><circle cx="12" cy="12" r="2.800"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500V5.500L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>',
}

const CONTROLS: Record<'touch' | 'desk', [what: string, how: string][]> = {
  touch: [['Move', 'Drag anywhere'], ['Burst', 'Tap the Burst button']],
  desk: [['Move', 'Mouse or arrow keys'], ['Burst', 'Click or Space'], ['Pause', 'Esc'], ['Sound', 'M']],
}
const controls = (kind: keyof typeof CONTROLS) => CONTROLS[kind].map(([what, how]) => `<div><dt>${what}</dt><dd>${how}</dd></div>`).join('')

$('ui').innerHTML = `
  <header id="bar"><div id="who"></div><dl id="legend">${controls('desk')}</dl><p id="search" role="status"></p><time id="since"></time><div class="tools"><button id="mute" class="icon"></button><button id="gear" class="icon" aria-label="Settings" title="Settings">${ICON.gear}</button><button id="stop" class="icon" aria-label="Pause" title="Pause (Esc)">${ICON.pause}</button></div></header>
  <p id="hint" role="status"></p>
  <div id="count" role="status"></div>
  <button id="burst" aria-label="Burst"><i></i><span>Burst</span></button>
  <div id="film"><span>Replay</span><button data-do="speed" id="speed">1×</button><button data-do="skip">Next point</button><button data-do="leave">Done</button></div>
  <main id="sheet" tabindex="-1"></main>`

function start() {
  let gfx: Gfx
  try {
    gfx = new Gfx($<HTMLCanvasElement>('view'), $<HTMLCanvasElement>('over'))
  } catch {
    report('game_error', { error: 'No graphics' })
    $('sheet').innerHTML = '<section class="card"><h2>Opposition couldn’t start</h2><p>Check that WebGL 2 is enabled or try another browser.</p></section>'
    document.body.dataset.mode = 'home'
    return
  }
  const sound = new Sound()
  const court = new Court(sound)
  let mode: Mode = 'home'
  let match = new Match(1)
  let tape = new Tape(1)
  let bots: Bot[] = []
  /** How far a replay has got. */
  let at = 0
  let speed = 1
  let acc = 0
  let shots: Partial<Record<ShotKind, number>> = {}
  let bursts = 0
  /** The last match was against the same rival by the same rules, and was played to the end. */
  let rematch = false
  /** The last rally of Together was the longest so far. */
  let record = false
  /** What the last match earned. */
  let earned: Cosmetic | null = null
  /** Set at the end of a match, to let the last point be seen. */
  let ending = 0
  /** The online game this player is in, if any. */
  let online: Session | null = null
  /** For an opponent, which goes on while playing a bot. */
  const waiting = () => !!online && typeof online.way === 'string' && !online.duel
  /** When that began. */
  let since = 0
  /** What was on the screen when an opponent turned up. It stays there while the countdown begins. */
  let before: Match | null = null
  /** How the last online game was entered. */
  let way: Way = 'host'
  /** What the next match against a bot changes about the rules, and what the game hosted online does. Empty for the standard game. */
  let custom = ''
  let hosted = ''
  /** Whether those are matches of the daily rule, of an event or of Together. */
  let sort: GameMode | undefined
  let hostedSort: GameMode | undefined
  let rule = todaysRule()
  let event = eventOn()
  /** Who the last online match was against. They may have left since. */
  let rival: { name: string; wins: number[]; session: Session; sort?: GameMode } | null = null
  /** The daily challenge that is being played or was played last, if the last match was one. */
  let challenge: Challenge | null = null
  /** The bot to play with, or the last one. Together always has the same one. */
  const level = () => (challenge ? levelOf(challenge.day) : isTogether(tape.setup.custom) ? PARTNER : saved.level)
  const bot = () => LEVELS[level()]
  let stopClock = () => {}
  /** The kind of match, for the counts. Never who the other player is. */
  const kind = () => ({ ...(rival ? { against: 'player', way: typeof way === 'string' ? way : 'join' } : { against: 'ai', rival: bot().name }), ...kindOf(tape.setup.custom, playing()), ...(challenge && { mode: 'challenge', scored: challenge.scored }) })
  const playing = () => (rival ? rival.sort : challenge ? undefined : sort)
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
  let reached = true

  const hands = new Hands($('view'), (x, y) => court.across(gfx, x, y), () => mode === 'play')
  hands.onChange = () => { shape(); hint() }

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
  const backdrop = (custom = '') => { if (!inMenu() || match.custom !== custom) attract(custom) }
  /** An online match goes on in all of these. */
  const inMatch = () => mode === 'found' || mode === 'play' || mode === 'pause'
  /** The settings are open, on top of the start screen or the pause screen. */
  let inSettings = false
  /** The browser's own way back goes back one screen as well, instead of out of the game. */
  const step = () => { if (!history.state?.inside) history.pushState({ inside: true }, '') }
  /** A pause shows its buttons only after a moment, so that a click or a key meant for the match presses none of them. */
  let settling = 0
  function settle() {
    document.body.classList.remove('settling')
    $('sheet').querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true, focusVisible: hands.means === 'keys' } as FocusOptions)
  }
  function show(to: Mode) {
    if (to !== 'online' && to !== 'invite' && to !== 'daily' && to !== 'event' && to !== 'together') unfollow()
    if (mode === 'invite') history.replaceState(history.state, '', location.pathname)
    mode = to
    inSettings = false
    document.body.dataset.mode = to
    document.body.classList.toggle('lobby', inMenu())
    document.body.classList.toggle('burstless', !match.terms.refill)
    document.body.classList.toggle('together', match.terms.together)
    acc = 0
    court.marker = !inMenu()
    if (to !== 'play') court.cursor = null
    if (to !== 'home') step()
    clearTimeout(settling)
    document.body.classList.toggle('settling', to === 'pause')
    if (to === 'pause') settling = window.setTimeout(settle, 500)
    document.title = to === 'found' ? `${rival!.name} is here · Opposition` : TITLE
    paint(true)
    shape()
    hint()
  }
  /** Fill in the screen. An update keeps the button in focus, and leaves alone what has not changed. */
  let painted = ''
  function paint(fresh = false) {
    const l = bot()
    $('who').innerHTML = inMenu() ? '' : rival ? `${dot(rival.name)}<b>${rival.name}</b> ${rank(rival.session.ranked?.leagues?.foe)}<span id="ping"></span>` : `<i style="--c:${l.color}"></i><b>${l.name}</b> <span>${l.label} AI</span>`
    const found = online?.link.foe
    const search = !waiting() || mode === 'wait' ? '' : `<button data-do="lobby">${found ? `${found.name} is here<span>. Connecting…</span>` : WAITS()}</button>`
    if (searched !== search) $('search').innerHTML = searched = search
    document.body.classList.toggle('waiting', !!search)
    showTime()
    const sheet = $('sheet')
    const screens: Partial<Record<Mode, () => string>> = { home, bots: rivals, custom: rules, challenge: () => challengeScreen(back, canShare, waiting()), daily: () => gathering(rule, dailyNote()), event: () => (event?.rule ? gathering(event.rule, eventNote(event, saved.cosmetics)) : ''), together, events: () => eventsPage(back, choice, saved.cosmetics), online: joining, invite: invited, account: joinUp, wait: way === 'rank' ? seeking : hosting, found: arrival, lost, pause, over: result }
    const html = (inSettings ? settings : screens[mode])?.() ?? ''
    if (!fresh && html === painted) return
    painted = html
    const focus = (document.activeElement as HTMLElement | null)?.dataset
    const at = fresh ? null : focus?.do ? `[data-do="${focus.do}"]` : focus?.join ? `[data-join="${focus.join}"]` : null
    const top = sheet.scrollTop
    const typing = document.activeElement?.id === 'code'
    const typed = document.querySelector<HTMLInputElement>('#code')
    sheet.innerHTML = html
    if (!fresh) sheet.scrollTop = top
    const input = document.querySelector<HTMLInputElement>('#code')
    if (typed && input && !fresh) {
      input.value = typed.value
      if (typing) return input.focus({ preventScroll: true })
    }
    if (html) ((at && sheet.querySelector<HTMLElement>(at)) || (sheet.querySelector<HTMLElement>('[data-first]') ?? sheet)).focus({ preventScroll: mode === 'bots' || !fresh, focusVisible: hands.means === 'keys' } as FocusOptions)
    else (document.activeElement as HTMLElement | null)?.blur()
  }

  let searched = ''
  const WAITS = () => `Waiting<span> for ${way === 'rank' ? 'a ranked match' : way === 'private' ? 'your friend' : isTogether(hosted) ? 'a partner' : 'a player'}</span>`
  /** Keep the time spent waiting right. */
  function showTime() {
    if (rule !== todaysRule() || event !== eventOn()) {
      rule = todaysRule()
      event = eventOn()
      if (mode === 'daily' || mode === 'event') does[mode]()
      else if (mode === 'home' || mode === 'events') paint()
    }
    const s = Math.floor((performance.now() - since) / 1000)
    const text = waiting() ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''
    for (const el of document.querySelectorAll('time')) if (el.textContent !== text) el.textContent = text
  }
  /** On the screens of a match against a bot: the place in line is still there. */
  const still = () => !waiting() ? '' : `
      <div class="line"><i class="pulse"></i><p><b>${WAITS()}</b> <time></time><br>You’re still in line. Your match starts by itself.</p><button data-do="lobby">Back to waiting</button></div>`
  const rank = (league?: string) => (league ? `<span class="rank">${star(league)}<span>${league} rank</span></span>` : '')
  const dot = (name: string) => `<i class="dot" style="--c:${colorOf(name)}"></i>`
  const back = '<button data-do="back" class="back">' + ICON.back + 'Back</button>'
  const choice = (id: string, label: string, options: [does: string, text: string, on: boolean][], off = false) => `
      <div class="choice" role="group" aria-labelledby="${id}"><span id="${id}">${label}</span>
        <div>${options.map(([does, text, on]) => `<button data-do="${does}" aria-pressed="${on}"${off ? ' aria-disabled="true"' : ''}>${text}</button>`).join('')}</div>
      </div>`
  const settings = () => {
    const touch = hands.means === 'touch' || matchMedia('(any-pointer: coarse)').matches
    return `
    <section class="card">${back}
      <h2>Settings</h2>
      ${touch ? choice('lift', 'When you lift your finger, the paddle', [['glide', 'Keeps going', !saved.stopOnLift], ['halt', 'Stops', saved.stopOnLift]]) + choice('side', 'Burst button', [['left', 'Left', saved.burstLeft], ['right', 'Right', !saved.burstLeft]]) : ''}
      ${choice('sound', 'Sound', [['loud', 'On', saved.sound], ['quiet', 'Off', !saved.sound]])}
      ${canMeet && !online ? `<h3>Your name online</h3><p class="name">${dot(saved.name)}<b>${saved.name}</b> <button data-do="rename">New name</button></p>` : ''}
      <h3>Controls</h3>
      <dl class="keys">${controls(touch ? 'touch' : 'desk')}</dl>
      ${mode === 'pause' && online?.duel?.late ? `<p class="ask">${STILL}</p><p id="until"></p>${stay()}` : ''}
    </section>`
  }
  /** Change a setting, use it at once and keep it. */
  function set(change: Partial<Saved>) {
    Object.assign(saved, change)
    save()
    hands.stopOnLift = saved.stopOnLift
    court.wears = saved.cosmetics
    document.body.classList.toggle('lefty', saved.burstLeft)
    hush()
    paint()
  }
  function wear(cosmetic: Cosmetic, on: boolean) {
    set({ cosmetics: { ...saved.cosmetics, [cosmetic]: on } })
  }
  const home = () => `
    <section class="card menu">
      <h1>Opposition</h1>
      <p>One ball, two paddles, first to 7.</p>
      <div class="ways tiles">
        <button data-do="bots" data-first>${ICON.bot}<b>Play against AI</b><small>Seven rivals, from newcomer to pro</small></button>
        ${canMeet ? `<button data-do="online">${ICON.online}<b>Play online</b><small>${!waiting() ? 'Join somebody or host a game' : way === 'rank' ? 'This stops the search for a ranked match' : 'You’re hosting. Go back to waiting'}</small></button>
        <button data-do="rank">${ICON.rank}<b>Play ranked</b><small>${waiting() ? (way === 'rank' ? 'You’re in line. Go back to waiting' : 'This stops hosting') : account === 'out' ? 'Climb the leaderboard with an account' : 'Climb the leaderboard'}</small></button>` : ''}
        <button data-do="challenge">${ICON.day}<b>Daily challenge</b><small>${teaser()}</small></button>
        <button data-do="daily">${ICON.rule}<b>${rule.name}</b><small>Today’s rule. Changes ${nextRule()}</small></button>
        <button data-do="together">${ICON.together}<b>Play together</b><small>Keep one rally going</small></button>
        <button data-do="custom">${ICON.custom}<b>Custom game</b><small>Play by your own rules</small></button>
      </div>
      ${banner(saved.cosmetics)}
      <p class="more">${canMeet ? '<a href="/leaderboard">Leaderboard</a>' : ''}${account === 'in' ? `<a href="${ACCOUNT_PAGE}">Account</a>` : ''}<button data-do="events" class="link">Events</button><a href="/">About the game</a></p>
    </section>`
  const rivals = () => `
    <section class="card menu">${back}
      <h2>Choose an AI rival</h2>
      ${custom ? `${chips(custom, sort)}<p class="note">${sort === 'event' ? 'Event matches' : sort ? 'Matches of the daily rule' : 'Custom matches'} don’t count in your results.</p>` : ''}
      <div class="ranks">${LEVELS.map((l, i) => {
        const won = saved.won[i], lost = saved.lost[i]
        return `<button data-level="${i}" ${i === saved.level ? 'data-first' : ''} style="--c:${l.color};--s:${12 + i * 3}px"><i></i><b>${l.name} <span>${l.label}</span></b><small>${l.about}</small><em>${won + lost && !custom ? `${won}–${lost}` : ''}</em></button>`
      }).join('')}</div>
    </section>`
  /** What a game changes about the rules. */
  const chips = (custom?: string, sort?: GameMode) => (custom ? `<span class="chips">${[...(sort === 'event' ? ['Event'] : sort === 'daily' ? ['Daily rule'] : []), ...describe(custom)].map((text) => `<span>${text}</span>`).join('')}</span>` : '')
  /** What hosting would end, if anything. */
  const replaces = () => (waiting() && canMeet ? `<p class="note">${way === 'rank' ? 'Hosting stops the search for a ranked match.' : 'Hosting replaces the game you’re hosting now.'}</p>` : '')
  const together = () => intro({ best: saved.together, list: rows((games ?? []).filter((g) => isTogether(g.custom))), icon: ICON.bot, back, online: canMeet, note: replaces() })
  const GROUPS: [string, Option[]][] = [['Length', ['points', 'time', 'ball', 'rally']], ['Ball', ['balls', 'spin', 'growth', 'guide']], ['Paddles', ['paddle', 'size', 'stamina', 'burst']], ['Court', ['stars', 'gravity', 'meteors', 'walls', 'light', 'net']]]
  const rules = () => {
    const o = readOptions(saved.custom)
    const idle = moot(o)
    const row = (key: Option) => choice(`rule-${key}`, OPTIONS[key].label + (!idle.includes(key) ? '' : key === 'stamina' ? ': not used when paddles follow you' : key === 'guide' ? ': none when only the ball gives light' : ''), OPTIONS[key].choices.map(([value, text]) => [`${key}:${value}`, text, o[key] === value]), idle.includes(key))
    const kinds = MOTES.map((key) => `<button data-do="${key}:" aria-pressed="${o[key] === 'normal' && !idle.includes(key)}"${idle.includes(key) ? ' aria-disabled="true"' : ''}>${OPTIONS[key].label}</button>`).join('')
    return `
    <section class="card menu rules">${back}
      <h2>Custom game</h2>
      <p>Change any rule. The match you see plays by them.</p>
      ${GROUPS.map(([title, keys]) => `<h3>${title}</h3>${keys.map(row).join('')}`).join('')}
      <h3>Power-ups</h3>
      <div class="choice" role="group" aria-labelledby="kinds"><span id="kinds">Which ones</span><div>${kinds}</div></div>
      ${row('often')}
      <div class="go">
        <div role="status">${chips(custom) || '<span class="chips">Standard rules</span>'}${saved.custom ? '<button data-do="standard">Reset</button>' : ''}</div>
        ${replaces()}
        <div class="row">${canMeet ? '<button data-do="hostCustom" class="main">Host public</button><button data-do="privateCustom" class="main">Host private</button>' : ''}<button data-do="bots"${canMeet ? '' : ' class="main"'}>Play an AI</button></div>
      </div>
    </section>`
  }
  /** Change one rule. Without a value, turn it on or off. */
  function tweak(change: string) {
    const o = readOptions(saved.custom)
    const [key, value] = change.split(':') as [Option, string]
    if (moot(o).includes(key)) return
    saved.custom = writeOptions(readOptions(`${saved.custom}, ${key}:${value || (o[key] === 'normal' ? 'off' : 'normal')}`))
    adopt()
  }
  function adopt() {
    save()
    custom = customOf(saved.custom)
    attract(custom)
    paint()
  }
  const meantime = () => `<div class="row"><button data-do="practice" data-first class="main">${way !== 'rank' && isTogether(hosted) ? 'Play with a bot' : 'Play an AI'} while you wait</button><button data-do="stop">Stop waiting</button></div>`
  const arrival = () => {
    const { you, foe } = rival!.session.ranked?.leagues ?? {}
    return `
    <section class="found"><h2>${match.terms.together ? 'Partner found' : 'Match found'}</h2>
      <p class="big"><span>${dot(saved.name)}${saved.name}${rank(you)}</span> <small>${match.terms.together ? 'together with' : 'against'}</small> <span>${dot(rival!.name)}${rival!.name}${rank(foe)}</span></p>
      ${chips(match.custom, playing())}${playing() === 'daily' ? `<p>${aboutThis()}</p>` : ''}
      <p>${online?.link.room?.ranked ? 'Your ranked match' : match.terms.together ? 'Your rally' : 'Your match'} starts in</p><p id="starts" class="block"></p>
    </section>`
  }
  const linkTo = (code: string) => `${location.origin}/play?join=${code}`
  const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches
  /** Whether the link was copied just now. `false` if the browser would not. */
  let copied: boolean | null = null
  /** Sign-in could not be reached. */
  let shut = false
  const PUBLIC = 'Ranked matches are public. Your name, results and replays can be watched and featured.'
  const joinUp = () => account === 'wait' ? `
    <section class="card">${back}
      <h2>Signing you in</h2>
      <div class="pulse"></div>
    </section>` : `
    <section class="card">${back}
      <h2>Climb the leaderboard</h2>
      <p>Find a match against somebody at your level, win points and earn your star. You need a Stay Put Games account for that. Everything else works without one.</p>
      <p class="note">${PUBLIC}</p>
      <p class="ask" role="status">${shut ? 'Sign-in can’t be reached right now. Try again in a minute.' : ''}</p>
      <div class="row"><button data-do="signIn" data-first class="main">Sign in or create an account</button><button data-do="online">Play online instead</button></div>
    </section>`
  const seeking = () => {
    const { foe = null, widened = false } = online?.link ?? {}
    const wait = 'You can play an AI in the meantime.'
    const text = foe ? 'Connecting. This takes a few seconds.'
      : widened ? `Nobody at your level is looking right now, so you’ll play whoever turns up. Losing to somebody much better costs very little. ${wait}`
      : `Looking for somebody at your level. ${wait}`
    return `
    <section class="card">${back}
      <h2>${foe ? 'Found somebody' : 'Looking for an opponent'}</h2>
      <p class="big">${foe ? dot(foe.name) + foe.name : dot(saved.name) + saved.name}</p>
      <p role="status">${text}</p>${foe ? '' : `<p class="note">${PUBLIC}</p>`}
      <div class="so-far"><i class="pulse"></i>${foe ? '' : '<time></time>'}</div>
      ${foe ? '' : meantime()}
    </section>`
  }
  const hosting = () => {
    const foe = online?.link.foe
    const code = online?.link.room?.code
    return `
    <section class="card">${back}
      <h2>${foe ? 'Somebody is here' : way === 'private' ? 'Waiting for your friend' : isTogether(hosted) ? 'Waiting for a partner' : 'Waiting for a player'}</h2>
      <p class="big">${foe ? dot(foe.name) + foe.name : dot(saved.name) + saved.name}</p>
      <p role="status">${foe ? 'Connecting. This takes a few seconds.' : `${way === 'private' ? 'Only somebody with your link or code can join.' : 'Anybody online can join. Your link or code brings a friend straight here.'} ${isTogether(hosted) ? 'The rally' : 'The match'} starts by itself.`}</p>${chips(hosted, hostedSort)}
      ${foe || !code ? '' : `<div class="code"><b aria-label="Your code: ${[...code].join(' ')}">${code}</b><button data-do="copy">${copied ? 'Link copied' : 'Copy link'}</button>${canShare ? '<button data-do="share">Send link</button>' : ''}</div>${copied === false ? `<p class="address">${linkTo(code)}</p>` : ''}
      <p class="note">With the code, they choose “Play online” and type it in.</p>`}
      <div class="so-far"><i class="pulse"></i>${foe ? '' : '<time></time>'}</div>
      ${foe ? '' : meantime()}
    </section>`
  }
  /** Games to join. */
  const rows = (list: OpenGame[]) => list.map((g, i) => `<button data-join="${g.id}" ${i ? '' : 'data-first'} style="--c:${colorOf(g.name)};--s:20px"><i></i><b>${g.name}</b>${chips(g.custom, g.mode) || '<small>Waiting for somebody to play</small>'}</button>`).join('')
  const joining = () => {
    const to = online?.link
    if (to) return `
    <section class="card">${back}
      <h2>Joining</h2>
      <p class="big">${dot(wanted)}${wanted}</p>
      <p role="status">Connecting. This takes a few seconds.</p>
      <div class="pulse"></div>
    </section>`
    const some = !!games?.length
    return `
    <section class="card">${back}
      <h2>Play online</h2>
      <p role="status">${!reached ? 'The list can’t be reached. Trying again…' : !games ? 'Looking for games…' : some ? 'These players are waiting for somebody.' : 'Nobody is waiting right now. Host a game, and play an AI until somebody joins.'}</p>
      <div class="ranks">${rows(games ?? [])}</div>
      <h3>Host a game</h3>
      <div class="ways pair">
        <button data-do="host" ${some ? '' : 'data-first'}><b>Public</b><small>Anybody online can join</small></button>
        <button data-do="private"><b>Private</b><small>Only with your link or code</small></button>
        <button data-do="together"><b>Together</b><small>Keep one rally going</small></button>
        <button data-do="custom"><b>Custom</b><small>Change the rules first</small></button>
      </div>
      <h3><label for="code">Join with a code</label></h3>
      <form id="enter"><input id="code" placeholder="Five letters" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><button>Join</button></form>
      <p class="ask" role="status">${wrong}</p>
    </section>`
  }
  /** What was wrong with the code that was typed in. */
  let wrong = ''
  async function enter(text: string) {
    const code = toCode(text)
    const game = code ? await findGame(code).catch(() => undefined) : null
    if (mode !== 'online' || online) return
    if (game?.open) return joinGame(game)
    wrong = !code ? 'A code has five letters.' : game === undefined ? 'The game can’t be looked up. Try again in a minute.' : game ? 'That game already has two players.' : 'No game has that code right now.'
    paint()
    document.querySelector('.ask')?.scrollIntoView({ block: 'nearest' })
  }
  /** Where a friend's link leads: `null` if nowhere any more, and `undefined` until that is known. */
  let invitation: Invitation | null | undefined
  const invited = () => {
    const name = invitation?.name
    return `
    <section class="card">
      <h2>${invitation?.open ? 'You’re invited' : invitation ? 'Somebody was faster' : invitation === null ? 'That game is over' : 'Looking for your game'}</h2>
      ${invitation?.open ? `<p class="big">${dot(name!)}${name}</p><p role="status">${isTogether(invitation.custom) ? 'wants to keep a rally going with you. You play together, not against each other.' : `wants to play Opposition with you: a paddle duel${invitation.mode === 'event' ? ' by the rules of an event' : invitation.mode ? ' by the daily rule' : invitation.custom ? ' with custom rules' : ', first to 7'}.`}</p>${chips(invitation.custom, invitation.mode)}` : `<p role="status">${invitation ? `${name}’s game already has two players.` : invitation === null ? 'Your friend has left it. Ask them for a new link.' : 'This takes a moment.'}</p>`}
      <div class="row">${invitation?.open ? `<button data-do="accept" data-first class="main">${isTogether(invitation.custom) ? 'Play together' : 'Join the match'}</button>` : ''}<button data-do="home" ${invitation?.open ? '' : 'data-first'}>Main menu</button></div>
      ${invitation?.open ? `<h3>Controls</h3><dl class="keys">${controls(hands.means === 'touch' ? 'touch' : 'desk')}</dl>` : ''}
    </section>`
  }
  const ENDS: Record<Ending, [string, string]> = {
    gone: ['That game is over', 'The host has left. Pick another game or host your own.'],
    full: ['Somebody was faster', 'That game already has two players.'],
    account: ['You’re signed out', 'Ranked matches need an account.'],
    busy: ['It’s busy', 'Too many games are open right now. Try again in a minute.'],
    left: ['They left', 'The other player has left the game.'],
    lost: ['Connection lost', 'Nothing has been heard from the other player for a while.'],
    failed: ['Couldn’t connect', 'The two of you couldn’t be connected. Try again, or try another network.'],
    idle: ['You’re no longer connected', 'Nobody asked for a rematch for a while.'],
    lapsed: ['The match has ended', 'It was paused for too long, so nobody wins.'],
    split: ['Different versions', 'The two of you have different versions of the game. Reload the page on both sides.'],
  }
  /** What a ranked match did to this player's place. */
  const verdict = () => {
    const ranked = rival?.session.ranked
    if (!ranked) return ''
    const { counts, verdict } = ranked
    const { rating, league, placing } = verdict?.you ?? {}
    const text = !counts ? `This match didn’t count. You two had already met ${MEETINGS} times today.`
      : !verdict ? 'Checking the result…'
      : placing !== undefined ? `Placement match ${PLACEMENT - placing} of ${PLACEMENT}`
      : `<b>${verdict.change < 0 ? '−' : '+'}${Math.abs(verdict.change)}</b> Your rating is ${rating}, ${rank(league)}.`
    const how = mode === 'lost' && counts && verdict ? (verdict.won ? 'You win. ' : 'This counts as a defeat. ') : ''
    return `<p class="verdict" role="status">${how}${text}</p>`
  }
  const more = () => (way === 'rank' ? '<button data-do="rank" data-first class="main">Find another match</button>' : isTogether(hosted) ? '<button data-do="together" data-first class="main">Find another partner</button>' : '<button data-do="online" data-first class="main">Play somebody else</button>')
  const lost = () => `
    <section class="card">${back}
      <h2>${why === 'left' && rival ? `${rival.name} left` : ENDS[why][0]}</h2><p>${why === 'lapsed' && isTogether(hosted) ? 'It was paused for too long.' : ENDS[why][1]}</p>${verdict()}
      <div class="row">${more()}</div>
    </section>`
  const STILL = 'Are you still there?'
  const warning = () => (online?.ranked?.counts ? ' Leaving counts as a defeat.' : '')
  const stay = () => `<div class="row">${online?.duel?.canStay ? '<button data-do="stay" class="main">I need more time</button>' : '<button aria-disabled="true">No more time left</button>'}</div>`
  const pause = () => {
    const duel = online?.duel
    const foe = rival?.name
    if (duel && aside) return `
    <section class="card"><h2>The ball is still in play</h2>
      <p>You have used your ${PAUSES} pauses for this match.${warning()}</p>
      <div class="row"><button data-do="resume" data-first class="main">Keep playing</button><button data-do="settings">Settings</button><button data-do="home">Leave</button></div>
    </section>`
    const theirs = duel?.holder === 1
    return `
    <section class="still"><h2 class="block">Paused</h2>
      <div class="then">
        ${!duel ? '' : `<p${duel.late ? ` class="ask">${STILL}` : `>${theirs ? `${foe} paused the match.` : `You have ${duel.pauses || 'no'} ${duel.pauses === 1 ? 'pause' : 'pauses'} left in this match.`}${warning()}`}</p><p id="until"></p>`}
        ${challenge ? challengePause(challenge) : `<div class="row"><button data-do="resume" ${theirs ? 'id="wait"' : 'data-first class="main"'}>Resume</button><button data-do="settings">Settings</button>${duel ? '<button data-do="home">Leave</button>' : `<button data-do="again">Start over</button>${match.terms.together ? '' : '<button data-do="bots">Change rival</button>'}${match.custom && !sort ? '<button data-do="custom">Change rules</button>' : ''}<button data-do="home">Main menu</button>`}</div>`}${still()}
        ${duel?.late ? stay() : ''}
      </div>
    </section>`
  }
  /** Keep the times on the pause screen right, without replacing a button that is being pressed. */
  function tell() {
    const until = document.getElementById('until')
    const duel = online?.duel
    if (!until || !duel) return
    const own = Math.ceil(duel.ownFor * TICK)
    const end = duel.endsIn === null ? null : Math.ceil(duel.endsIn * TICK)
    const say = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text }
    say(until, end !== null ? `The match ends in ${Math.floor(end / 60)}:${String(end % 60).padStart(2, '0')}${online?.ranked?.counts ? ', and you both lose' : ''}.` : duel.holder === 1 ? 'A countdown starts before it goes on.' : own ? `${rival?.name} can resume in ${own} s.` : `${rival?.name} can resume now too.`)
    const wait = document.getElementById('wait')
    if (!wait) return
    say(wait, own ? `Resume in ${own} s` : 'Resume')
    wait.setAttribute('aria-disabled', String(!!own))
    wait.classList.toggle('main', !own)
  }
  const shared = () => {
    const foe = rival?.name
    const gone = !!foe && !online
    const news = gone ? (why === 'idle' ? 'You are no longer connected.' : `${foe} has left.`) : online?.invited && !online.asked ? `${foe} wants to go again.` : ''
    const go = gone ? more() : foe ? `<button data-do="rematch" data-first class="main" ${online!.asked ? 'aria-disabled="true"' : ''}>${online!.asked ? 'Waiting for them…' : 'Go again'}</button>` : '<button data-do="again" data-first class="main">Go again</button>'
    return outcome(match, saved.together, foe ? 'person' : 'bot', foe ?? bot().name, record, `${earned ? prize(earned) : ''}
      ${foe ? `<p class="ask" role="status">${news}</p>` : ''}
      <div class="row">${go}<button data-do="replay">Watch replay</button>${!foe && canMeet ? '<button data-do="together">Play with a person</button>' : ''}<button data-do="home">${foe && !gone ? 'Leave' : 'Main menu'}</button></div>${still()}`)
  }
  const result = () => {
    if (match.terms.together) return shared()
    if (challenge) return challengeResult(challenge, canShare, earned ? prize(earned) : '', still())
    const won = match.winner === 0
    const l = LEVELS[saved.level]
    const next = LEVELS[saved.level + 1]
    const foe = rival?.name
    const mine = (Object.keys(SHOTS) as ShotKind[]).filter((k) => shots[k]).map((k) => `<li class="${k}">${SHOTS[k].name} <b>${shots[k]}</b></li>`).join('')
    const title = foe ? (won ? `You beat ${foe}` : `${foe} wins`) : won ? (next ? `You beat ${l.name}` : 'You beat the pro') : `${l.name} wins`
    const buttons = rival && !online
      ? `${more()}<button data-do="replay">Watch replay</button><button data-do="home">Main menu</button>`
      : rival && online
      ? online.ranked ? `${more()}<button data-do="replay">Watch replay</button><button data-do="home">Main menu</button>` : `<button data-do="rematch" data-first class="main" ${online.asked ? 'aria-disabled="true"' : ''}>${online.asked ? 'Waiting for them…' : 'Rematch'}</button><button data-do="replay">Watch replay</button><button data-do="home">Leave</button>`
      : `${won && next ? `<button data-do="next" data-first class="main">Face ${next.name}</button><button data-do="again">Rematch</button>` : '<button data-do="again" data-first class="main">Rematch</button>'}<button data-do="replay">Watch replay</button><button data-do="bots">Change rival</button>${match.custom && !sort ? '<button data-do="custom">Change rules</button>' : ''}<button data-do="home">Main menu</button>`
    return `
    <section class="card"><h2>${title}</h2>
      <p class="score">${match.score[0]}<span>:</span>${match.score[1]}</p>
      <ul class="shots">${mine}</ul>
      <p>Longest rally: ${match.best} hits</p>
      ${verdict()}${earned ? prize(earned) : ''}
      ${rival && !rival.session.ranked ? `<p>Matches: you ${rival.wins[0]}, them ${rival.wins[1]}</p><p class="ask" role="status">${!online ? (why === 'idle' ? 'You are no longer connected.' : `${foe} has left.`) : online.invited && !online.asked ? `${foe} wants a rematch.` : ''}</p>` : ''}
      <div class="row">${buttons}</div>${still()}
    </section>`
  }

  /** Who hosts the game that was picked. */
  let wanted = ''
  function joinGame({ id, name, custom, mode }: OpenGame) {
    wanted = name
    goOnline({ join: id }, custom, mode)
    show('online')
  }
  /** Leave the online game, if there is one. */
  function quit() {
    unfollow()
    stayAwake(false)
    online?.leave()
    online = null
    stopClock()
    stopClock = () => {}
  }
  /** Keep a phone from locking itself while nobody touches it, such as in a pause. That would end the match. */
  let awake: Promise<WakeLockSentinel | null> | undefined
  function stayAwake(on: boolean) {
    void awake?.then((lock) => lock?.release())
    awake = on ? navigator.wakeLock?.request('screen').catch(() => null) : undefined
  }
  function goOnline(to: Way, rules = '', sort?: GameMode, tries = 0) {
    quit()
    rival = null
    way = to
    hosted = rules
    hostedSort = sort
    const what = kindOf(rules, sort)
    save()
    if (!tries) since = performance.now()
    if (!tries) report('player_searched', { way: typeof to === 'string' ? to : 'join', ...what })
    let found = false
    const session: Session = new Session(saved.name, way, {
      change: () => {
        if (rival?.session === session && (mode === 'over' || mode === 'lost')) return paint()
        if (online !== session) return
        // Whoever waits may be looking at something else by now.
        if (waiting()) {
          const { foe } = session.link
          document.title = foe ? `${foe.name} is here · Opposition` : TITLE
          if (foe && !found) sound.chime(5, 4, 0.5)
          found = !!foe
        }
        paint()
      },
      begin: () => {
        const { foe } = session.link
        if (online !== session || !foe || !session.duel) return
        rematch = rival?.session === session
        challenge = null
        rival = { name: foe.name, wins: session.wins, session, sort: session.link.room?.mode }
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
          return show('account')
        }
        if (typeof way === 'string' && !duel) {
          // That one came to nothing. There may be others.
          if (tries < 3) return goOnline(way, rules, sort, tries + 1)
          if (mode !== 'wait') return paint()
        }
        why = reason
        // A match that has been played to the end stays on the screen.
        if (rival && (match.winner !== null || mode === 'replay') && !inMenu()) return paint()
        attract()
        show('lost')
      },
    }, rules, sort)
    online = session
    paint()
    stopClock = clock(() => {
      session.beat()
      // Frames stop while the page is hidden. The match does not.
      if (performance.now() - last > 60) advance(performance.now())
    })
  }

  /** The screen of the daily rule or of an event. */
  const gathering = (its: Rule, note: string) => ruleScreen(its, note, back, canMeet ? takers().length : null, waiting() && hostedSort === sort && hosted === custom)
  function gather(to: GameMode, its?: Rule) {
    if (!its) return does.home()
    if (!waiting()) quit()
    rival = null
    custom = its.custom
    sort = to
    games = null
    backdrop(custom)
    show(to)
    if (canMeet) look()
  }
  /** Whoever waits for somebody to play that with, besides this player. */
  const takers = () => (games ?? []).filter((g) => g.mode === sort && g.custom === custom && g.id !== online?.link.room?.id)
  /** What the daily rule or event of this match says. It may be over by now. */
  const aboutThis = () => { const its = [...DAILY, ...Object.values(TWISTS)].find(({ custom }) => custom === match.custom); return its ? aboutRule(its) : '' }
  let unfollow = () => {}
  /** Keep the list of games up to date for as long as it is on the screen. */
  function look() {
    unfollow = followGames((found) => {
      reached = !!found
      if (found) games = found.filter((g) => isName(g.name))
      paint()
    })
  }

  function begin(level: number, again = false) {
    rival = challenge = null
    rematch = again
    if (!isTogether(custom)) saved.level = level
    save()
    const s = seed()
    tape = new Tape(s, { custom })
    match = tape.start()
    bots = [new Bot(LEVELS[level], 1, seed())]
    court.dress(YOU, hue(level))
    ready()
  }
  /** Play the challenge of a day. */
  function undertake(day: number, scored: boolean, again = false) {
    rival = null
    challenge = { day, scored }
    rematch = again
    const { tape: blank, bot } = challengeOf(day)
    tape = blank
    match = tape.start()
    bots = [bot]
    court.dress(YOU, hue(levelOf(day)))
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
    bursts = 0
    ending = 0
    earned = null
    ask = holder = null
    asking = staying = aside = ended = late = false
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
    while (at < tape.inputs.length) match.step(...tape.inputs[at++])
    match.events.length = 0
    court.clear()
    show('over')
  }

  /** Pause, or open the same screen while the match goes on if this player has no pause to take. */
  function hold() {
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
        document.title = `${STILL} · Opposition`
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

  /** One screen back. */
  function goBack() {
    if (inSettings) {
      inSettings = false
      if (holder === 1) ask = null
      if (mode !== 'home') step()
      paint(true)
    } else if (mode === 'found') step()
    else if (mode === 'play') hold()
    else if (mode === 'replay') leave()
    else if (challenge && (mode === 'over' || (mode === 'pause' && !challenge.scored))) does.challenge()
    else if (!rival && !challenge && (mode === 'pause' || mode === 'over')) does[match.terms.together ? 'together' : 'bots']()
    else if (mode === 'bots' && waiting()) show('wait')
    else if (mode === 'bots' && custom) does[sort ?? 'custom']()
    else if (mode === 'wait') does.stop()
    else if (mode === 'pause') does.resume()
    else if (mode === 'online' && online) does.online()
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
    again: () => begin(level(), mode === 'over'),
    next: () => begin(saved.level + 1),
    back: goBack,
    home: () => { if (!waiting()) quit(); rival = null; custom = ''; sort = undefined; backdrop(); show('home') },
    bots: () => { if (!waiting()) quit(); rival = null; backdrop(custom); show('bots') },
    practice: () => { custom = hosted; sort = hostedSort; if (isTogether(custom)) begin(PARTNER); else does.bots() },
    partner: () => begin(PARTNER),
    together: () => {
      if (waiting() && isTogether(hosted)) return does.lobby()
      if (!waiting()) quit()
      unfollow()
      rival = games = null
      custom = TOGETHER
      sort = 'together'
      backdrop(custom)
      show('together')
      if (canMeet) look()
    },
    custom: () => { if (!waiting()) quit(); rival = null; custom = customOf(saved.custom); sort = undefined; backdrop(custom); show('custom') },
    challenge: () => { if (!waiting()) quit(); rival = null; custom = ''; sort = undefined; backdrop(); show('challenge') },
    // An opponent who turned up would end it.
    try: () => { const day = today(); if (!useTry(day)) return paint(); quit(); undertake(day, true) },
    retry: () => undertake(challenge && !inMenu() ? challenge.day : today(), false, mode === 'over'),
    shareResult: () => {
      const day = mode === 'over' ? challenge!.day : today()
      const points = mode === 'over' ? challenge!.points : triedOn(day)?.points
      if (points) void shareResult(day, points, canShare, paint)
    },
    events: () => show('events'),
    ...Object.fromEntries((Object.keys(COSMETICS) as Cosmetic[]).flatMap((c) => [[`${c}-on`, () => { wear(c, true); if (c === 'firework') court.celebrate() }], [`${c}-off`, () => wear(c, false)]])),
    daily: () => gather('daily', rule),
    event: () => gather('event', event?.rule),
    anybody: () => {
      const [game] = takers()
      if (game) return joinGame(game)
      dropCode()
      goOnline('host', custom, sort)
      show('wait')
    },
    friend: () => { dropCode(); goOnline('private', custom, sort); show('wait') },
    standard: () => { saved.custom = ''; adopt() },
    hostCustom: () => { dropCode(); goOnline('host', custom, sort); show('wait') },
    privateCustom: () => { dropCode(); goOnline('private', custom, sort); show('wait') },
    host: () => { dropCode(); goOnline('host'); show('wait') },
    private: () => { dropCode(); goOnline('private'); show('wait') },
    accept: () => { if (invitation) joinGame(invitation) },
    copy: () => {
      const code = online?.link.room?.code
      if (!code) return
      navigator.clipboard.writeText(linkTo(code)).then(() => { copied = true }, () => { copied = false }).then(() => paint())
      setTimeout(() => { if (copied) { copied = null; paint() } }, 2500)
    },
    share: () => {
      const code = online?.link.room?.code
      if (code) void navigator.share({ title: 'Opposition', text: isTogether(hosted) ? 'Keep a rally going with me at Opposition!' : 'Play me at Opposition!', url: linkTo(code) }).catch(() => {})
    },
    lobby: () => { if (mode === 'play') return hold(); backdrop(hosted); show('wait') },
    stop: () => { quit(); if (way === 'rank') does.home(); else if (isTogether(hosted)) does.together(); else does.online() },
    online: () => { if (waiting() && way !== 'rank') return does.lobby(); quit(); rival = games = null; custom = wrong = ''; sort = undefined; backdrop(); show('online'); look() },
    rank: () => {
      if (waiting() && way === 'rank') return does.lobby()
      if (account === 'in') goOnline('rank')
      else quit()
      rival = null
      custom = ''
      sort = undefined
      backdrop()
      shut = false
      show(account === 'in' ? 'wait' : 'account')
    },
    signIn: () => {
      // The page may load again on the way, and then goes on from here.
      history.replaceState(history.state, '', '?ranked')
      shut = false
      signIn().catch(() => { shut = true }).then(() => paint())
    },
    stay: () => { staying = true },
    settings: () => { if (holder === 1) ask = 'pause'; inSettings = true; step(); paint(true) },
    glide: () => set({ stopOnLift: false }),
    halt: () => set({ stopOnLift: true }),
    left: () => set({ burstLeft: true }),
    right: () => set({ burstLeft: false }),
    loud: () => set({ sound: true }),
    quiet: () => set({ sound: false }),
    rename: () => { saved.name = randomName(); save(); paint() },
    rematch: () => { if (!online?.asked) online?.again() },
    replay: rewatch,
    leave,
    speed: () => { speed = speed === 4 ? 1 : speed * 2; $('speed').textContent = `${speed}×` },
    skip: () => {
      const n = match.score[0] + match.score[1]
      while (at < tape.inputs.length && match.score[0] + match.score[1] === n) match.step(...tape.inputs[at++])
      match.events.length = 0
      court.clear()
    },
  }
  $('ui').addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button')
    if (!b) return
    if (b.dataset.level) begin(+b.dataset.level)
    else if (b.dataset.join) { const game = games?.find((g) => g.id === b.dataset.join); if (game) joinGame(game) }
    else if (b.dataset.do?.includes(':')) tweak(b.dataset.do)
    else if (b.dataset.do) does[b.dataset.do]()
  })
  $('ui').addEventListener('submit', (e) => {
    e.preventDefault()
    void enter($<HTMLInputElement>('code').value)
  })
  $('stop').onclick = () => mode === 'play' && hold()
  $('burst').addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode === 'play') hands.burst() })
  const hush = () => {
    sound.volume(saved.sound ? 0.7 : 0, saved.sound ? 0.45 : 0)
    $('mute').innerHTML = saved.sound ? ICON.sound : ICON.mute
    $('mute').setAttribute('aria-label', saved.sound ? 'Mute' : 'Unmute')
    $('mute').title = `${saved.sound ? 'Mute' : 'Unmute'} (M)`
  }
  $('gear').onclick = () => (inSettings ? goBack : does.settings)()
  $('mute').onclick = () => { set({ sound: !saved.sound }); $('mute').blur() }

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLInputElement && !['Escape', 'ArrowUp', 'ArrowDown'].includes(e.code))) return
    if (e.code === 'KeyM') return $('mute').click()
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return
      if (inSettings && e.code === 'Escape') goBack()
      else if (mode === 'pause') does.resume()
      else if (mode === 'play' || e.code === 'Escape') goBack()
      return
    }
    if (mode === 'play') {
      if (hands.key(e.code, true, e.repeat)) e.preventDefault()
      return
    }
    // In menus the arrows go from button to button.
    const step = ['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(e.code) ? 1 : ['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(e.code) ? -1 : 0
    if (!step) return
    const all = [...document.querySelectorAll<HTMLElement>(mode === 'replay' ? '#film button' : '#sheet :is(button, a, input)')]
    const i = all.indexOf(document.activeElement as HTMLElement)
    all[(i < 0 ? (step > 0 ? 0 : -1) + all.length : i + step + all.length) % all.length]?.focus()
    e.preventDefault()
  })
  addEventListener('popstate', () => { if (!history.state?.inside) goBack() })
  addEventListener('keyup', (e) => hands.key(e.code, false))

  /** What to say to somebody who is new, one thing at a time, each until they have done it. */
  const LESSONS: { id: string; when: () => boolean; done: () => boolean; say: Record<Means, string> }[] = [
    { id: 'move', when: () => true, done: () => total() >= 2, say: { mouse: 'Move the mouse to meet the ball.', touch: 'Drag anywhere to meet the ball.', keys: 'Hold an arrow key to meet the ball.' } },
    { id: 'mote', when: () => match.motes.some((m) => m.age > -1), done: () => seen, say: { mouse: 'Send the ball through the light for a power-up.', touch: 'Send the ball through the light for a power-up.', keys: 'Send the ball through the light for a power-up.' } },
    { id: 'spin', when: () => !!match.terms.spin && !match.terms.together, done: () => total() - (shots.set ?? 0) >= 2, say: { mouse: 'Keep moving as you hit the ball and it bends.', touch: 'Keep moving as you hit the ball and it bends.', keys: 'Keep moving as you hit the ball and it bends.' } },
    { id: 'burst', when: () => match.p[0].charge >= 1 && !match.terms.together, done: () => bursts >= 2, say: { mouse: 'Move and click just as the ball arrives. A burst makes the shot stronger.', touch: 'Tap Burst just as the ball arrives. It makes the shot stronger.', keys: 'Move and press Space just as the ball arrives. A burst makes the shot stronger.' } },
    { id: 'rest', when: () => match.p[0].tired, done: () => false, say: { mouse: 'You’re out of breath. Stand still to recover.', touch: 'You’re out of breath. Stand still to recover.', keys: 'You’re out of breath. Stand still to recover.' } },
  ]
  let seen = false
  const total = () => Object.values(shots).reduce((a, b) => a + b, 0)
  function hint() {
    let text = ''
    if (mode === 'play' && resting() && !online?.duel?.stuck) text = ended ? `${rival?.name} resumed. Get ready…` : 'Get ready…'
    else if (mode === 'play' && online?.duel && match.winner === null && (online.duel.stuck || match.tick < 170)) text = online.duel.stuck ? `Waiting for ${online.link.foe?.name}…` : match.terms.together ? `You and ${online.link.foe?.name} keep this rally going.` : `You play ${online.link.foe?.name}. First to ${match.target}.${playing() === 'daily' ? ` ${aboutThis()}` : match.custom ? ' Custom rules.' : ''}${online.ranked?.counts ? ' This one is ranked.' : ''}`
    else if (mode === 'play' && playing() === 'daily' && match.tick < 240) text = aboutThis()
    else if (mode === 'play' && match.winner === null) {
      const tired = LESSONS[4]
      if (tired.when()) text = tired.say[hands.means]
      else
        for (const l of LESSONS) {
          if (saved.taught.includes(l.id)) continue
          if (l.done()) {
            saved.taught.push(l.id)
            save()
          } else if (l.when()) {
            text = l.say[hands.means]
            break
          }
        }
    }
    if ($('hint').textContent !== text) $('hint').textContent = text
  }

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
    gfx.free = { left: saved.burstLeft ? aside : 0, top: 52, right: w - (saved.burstLeft ? 0 : aside), bottom: h - (touch && upright ? 128 : 44) }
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
        duel.step(mode === 'play' ? hands.read(duel.live) : { to: Math.round(me.y * 1000), burst: false }, staying ? 'stay' : ask)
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
      if (e.type === 'hit' && !e.who) shots[e.kind] = (shots[e.kind] ?? 0) + 1
      if (e.type === 'burst' && !e.who) bursts++
      if (e.type === 'mote') seen = true
      if (e.type === 'over') {
        const together = isTogether(tape.setup.custom)
        const { score, tick, best } = online?.duel?.live ?? match
        if (together) record = keep(saved.together, rival ? 'person' : 'bot', best)
        else if (online?.duel) online.wins[e.who]++
        else if (challenge) {
          challenge.points = pointsOf(tape)
          if (challenge.scored) finishTry(challenge.day, challenge.points)
        } else if (!match.custom) (e.who ? saved.lost : saved.won)[saved.level]++
        const cosmetic = earns(playing() === 'event' ? match.custom : undefined)
        if (cosmetic && !(cosmetic in saved.cosmetics)) wear((earned = cosmetic), true)
        save()
        report('match_over', { ...kind(), ...(!together && { won: !e.who, score: score[0], score_against: score[1] }), seconds: Math.round(tick * TICK), longest_rally: best, bursts, ...Object.fromEntries(Object.entries(shots).map(([shot, n]) => [`shots_${shot}`, n])) })
        ending = 1.1
        if (together ? record : !e.who) sound.chime(4, 7, 0.45)
        else if (together) sound.chime(2, 3, 0.35)
      }
    }
  }

  /** How long the other player's moves take to get here and back. */
  function lag() {
    const el = document.getElementById('ping')
    if (!el || !online) return
    const { ping, path } = online.link
    const text = ping === null ? '' : `${Math.round(ping)} ms · ${path ?? 'Direct'}`
    if (el.textContent !== text) el.textContent = text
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
      if (mode === 'found' && !duel.rest) face()
    }
    count()
    showTime()
    if (turnDay()) paint()
    if (mode === 'pause') tell()
    if (ending > 0 && (ending -= dt) <= 0 && (mode === 'play' || mode === 'pause')) show('over')
    if (mode === 'replay' && at >= tape.inputs.length && (ending = ending > 0 ? ending : 1.2) - dt <= 0) show('over')
    return dt
  }
  const going = () => mode !== 'over' && (mode !== 'pause' || !!online?.duel)
  function frame(now: number) {
    requestAnimationFrame(frame)
    const dt = advance(now)
    if (going()) hint()
    lag()
    // A computer that cannot keep up gets a softer picture instead of a slower game.
    slow = dt > 1 / 38 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 60 && gfx.quality > 0.5) {
      gfx.quality -= 0.25
      slow = 0
    }
    shape()
    court.cursor = mode === 'play' && hands.means === 'mouse' ? hands.target : null
    const k = match.winner !== null || resting() ? 1 : Math.min(1, acc / TICK)
    gfx.begin(now / 1000)
    court.update(before ?? match, k, going() && !resting() ? dt : 0)
    court.draw(gfx, before ?? match, k, inMenu() ? 0.85 : ['over', 'pause', 'found'].includes(mode) ? 0.35 : 1)
    gfx.end()
    if (document.body.classList.contains('touch')) $('burst').style.setProperty('--k', String(match.p[0].charge))
  }

  set({})
  sound.play(3)
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, () => sound.unlock(), true)
  const away = () => {
    // An online match stops only for a pause. Whoever waits for one wants to hear it start.
    if (online?.duel) return
    if (!online) sound.suspend(true)
    if (mode === 'play' && match.winner === null) show('pause')
  }
  addEventListener('blur', away)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return away()
    sound.suspend(false)
    // The browser lets the phone lock again whenever the page is hidden.
    if (online?.duel) stayAwake(true)
  })
  addEventListener('focus', () => sound.suspend(false))
  $('view').addEventListener('webglcontextlost', (e) => e.preventDefault())
  $('view').addEventListener('webglcontextrestored', () => location.reload())
  if (new URLSearchParams(location.search).has('dev')) void mayDevelop().then((may) => may && Object.assign(window, { op: { get match() { return match }, get tape() { return tape }, get mode() { return mode }, get online() { return online }, court, gfx, begin } }))

  reportLeaving(() => ({ screen: mode, ...(!inMenu() && match.terms.together && kindOf(TOGETHER, 'together')) }))
  attract()
  show('home')
  const { search: asked } = location
  if (canMeet) {
    void followAccount(() => {
      if (mode === 'account' && account === 'in') does.rank()
      else paint()
    })
    // From the leaderboard, or back from signing in.
    if (new URLSearchParams(asked).has('ranked')) {
      history.replaceState(history.state, '', location.pathname)
      does.rank()
    }
  }
  if (new URLSearchParams(asked).has('challenge')) {
    history.replaceState(history.state, '', location.pathname)
    does.challenge()
  } else if (new URLSearchParams(asked).has('daily')) {
    history.replaceState(history.state, '', location.pathname)
    does.daily()
  } else if (new URLSearchParams(asked).has('together')) {
    history.replaceState(history.state, '', location.pathname)
    does.together()
  }
  const code = canMeet && toCode(asked)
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
  requestAnimationFrame(frame)
}
start()

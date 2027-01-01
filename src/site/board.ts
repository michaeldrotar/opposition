import '../arrive'
import { LEAGUES, seasonKey, seasonName, seasonOf, seasonsUntil } from '../core/rank'
import { followAccount } from '../net/account'
import { canMeet, followBoard } from '../net/lobby'
import { colorOf, isName } from '../net/names'
import type { Standing } from '../net/room'
import { star } from '../star'
import { drawSky, followWidth, type Placed } from './sky'
import './pad'

const $ = (id: string) => document.getElementById(id)!
const cell = (tag: 'td' | 'th', text: string | number) => {
  const el = document.createElement(tag)
  el.textContent = String(text)
  return el
}

function row({ name, rating, league, won, lost, you }: Standing & { you: boolean }, i: number) {
  const tr = document.createElement('tr')
  tr.classList.toggle('you', you)
  const player = cell('th', you ? `${name} (you)` : name)
  player.scope = 'row'
  const dot = document.createElement('i')
  dot.style.setProperty('--c', isName(name) ? colorOf(name) : '#fff')
  player.prepend(dot)
  const rank = cell('td', league ?? '')
  if (league) rank.insertAdjacentHTML('afterbegin', star(league))
  tr.append(cell('td', i + 1), player, rank, cell('td', rating ?? ''), cell('td', won), cell('td', lost))
  return tr
}

const now = Date.now()
const seasons = seasonsUntil(now)
const asked = new URLSearchParams(location.search).get('season')
/** An address that names no season so far leads to this one. */
const season = seasons.find((s) => seasonKey(s) === asked) ?? seasonOf(now)
const past = season !== seasonOf(now)

/** What the board says about whoever is looking at it. */
function yours({ placing, rating, league, won, lost }: Standing) {
  if (past) return placing === undefined ? `You finished this season with a rating of ${rating}. Your rank was ${league}.` : won + lost ? 'You played too few ranked matches to be placed in this season.' : ''
  return placing === undefined ? `Your rating is ${rating}. Your rank is ${league}.` : `You have ${placing} more ranked ${placing === 1 ? 'match' : 'matches'} to play until you’re placed.`
}

$('season').textContent = seasonName(season)
$('seasons').replaceChildren(...seasons.map((s) => {
  const li = document.createElement('li')
  const a = document.createElement('a')
  a.href = s === seasonOf(now) ? '/leaderboard' : `/leaderboard?season=${seasonKey(s)}`
  a.textContent = seasonName(s)
  if (s === season) a.setAttribute('aria-current', 'page')
  li.append(a)
  return li
}))
$('first').hidden = seasons.length > 1
$('ranks').innerHTML = LEAGUES.map(({ name, kind, from }) => `<li>${star(name)}<b>${name}</b> <span>${kind}</span> <span>${Number.isFinite(from) ? `from ${from}` : `below ${LEAGUES.at(-2)!.from}`}</span></li>`).join('')

const sky = document.querySelector<SVGSVGElement>('#sky')!
let stars: Placed[] = []
const draw = () => drawSky(sky, stars, season)
followWidth(sky, draw)

const unreachable = 'The leaderboard can’t be reached right now.'
if (canMeet) {
  void followAccount(() => {})
  followBoard(season, (board) => {
    if (!board) {
      if (!stars.length) $('state').textContent = `${unreachable} It shows up here once you’re connected.`
      return
    }
    const { top, you } = board
    const shines = top.some((p) => p.you)
    $('state').textContent = top.length ? '' : past ? 'Nobody was placed in this season, so its sky stayed dark.' : 'This sky is still dark. Nobody has played enough ranked matches this season yet, so the first star is free.'
    $('you').textContent = you ? `${yours(you)}${shines ? ' Your star has a ring around it.' : ''}` : ''
    for (const id of ['ranking', 'skip']) $(id).hidden = !top.length
    $('ranking').querySelector('tbody')!.replaceChildren(...top.map(row))
    sky.setAttribute('aria-label', top.length ? `A night sky with ${top.length === 1 ? 'one star' : `${top.length} stars`}, one for each placed player. The table below lists them.` : 'A dark sky without any stars')
    stars = top
    draw()
  })
} else $('state').textContent = unreachable

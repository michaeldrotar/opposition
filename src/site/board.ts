import { seasonName, seasonOf } from '../core/rank'
import { followAccount } from '../net/account'
import { canMeet, followBoard } from '../net/lobby'
import { colorOf, isName } from '../net/names'
import type { Standing } from '../net/room'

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
  tr.append(cell('td', i + 1), player, cell('td', league ?? ''), cell('td', rating ?? ''), cell('td', won), cell('td', lost))
  return tr
}

const unreachable = 'The leaderboard can’t be reached right now.'
$('season').textContent = seasonName(seasonOf(Date.now()))
if (canMeet) {
  void followAccount(() => {})
  followBoard((board) => {
    if (!board) {
      $('state').textContent = unreachable
      return
    }
    const { top, you } = board
    $('state').textContent = top.length ? '' : 'Nobody has played enough ranked matches this season yet. The first place is free.'
    $('you').textContent = !you ? '' : you.placing !== undefined ? `You have ${you.placing} more ranked ${you.placing === 1 ? 'match' : 'matches'} to play until you’re placed.` : `Your rating is ${you.rating}, ${you.league}.`
    $('ranking').hidden = !top.length
    $('ranking').querySelector('tbody')!.replaceChildren(...top.map(row))
  })
} else $('state').textContent = unreachable

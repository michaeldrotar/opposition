import { change, LEAGUES, START } from '../core/rank'
import { drawSky, followWidth } from './sky'

/** The drawings and small tables of the page, which stand still. */
const $ = (i: string) => document.getElementById(i)!
export const GLYPH: Record<string, string> = {
  quicken: 'M-7-7l7 7l-7 7M1-7l7 7l-7 7',
  split: 'M-9 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0M0 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0',
  charge: 'M2-9l-7 10h5l-2 8l7-10h-5z',
  lantern: 'M0-9v3M0 6v3M-9 0h3M6 0h3M-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  well: 'M0 0m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M-9 0a9 9 0 0 1 9-9M9 0a9 9 0 0 1-9 9',
  veil: 'M3-8a8 8 0 1 0 0 16a6 8 0 0 1 0-16',
}

$('reach').innerHTML =
  [
    ['Walking on full stamina', 60, '#a9c8ff'],
    ['One burst, even when tired', 100, '#ffb65c'],
  ]
    .map(([a, w, c]) => `<div>${a}<div><i style="width:${w}%;background:${c}"></i></div></div>`)
    .join('') + '<small>Share of the court you can cross</small>'

const race = (p: number, n: number) => {
  let s = 0,
    c = 1
  for (let k = 0; k < n; k++) {
    s += c * p ** n * (1 - p) ** k
    c = (c * (n + k)) / (k + 1)
  }
  return s
}
const odds = () => {
  const p = Number(($('odd') as HTMLInputElement).value) / 100,
    v = [p, race(p, 7), 1 - (1 - p) ** 7]
  v.forEach((x, i) => {
    $('o' + i).textContent = x < 0.01 ? 'under 1%' : i === 2 && x > 0.99 ? 'over 99%' : Math.round(x * 100) + '%'
    if (i) $('t' + i).style.width = x * 100 + '%'
  })
}
$('odd').oninput = odds
odds()

$('motes').innerHTML = [
  ['quicken', '#4dffc0', 'Quicken', 'Your shots fly faster for a few hits.'],
  ['split', '#b373ff', 'Split', 'A second ball. Miss one and the other plays on.'],
  ['charge', '#ff9e26', 'Charge', 'Your burst is ready again.'],
  ['lantern', '#ffe699', 'Lantern', 'See the true path of every spin.'],
  ['well', '#7fb0ff', 'Well', 'Gravity in midcourt bends every ball.'],
  ['veil', '#ff86c6', 'Veil', 'Your ball goes dark past the net.'],
]
  .map(
    ([k, c, n, d]) =>
      `<div><svg viewBox="-20 -20 40 40" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px ${c})"><circle r="18"/><path d="${GLYPH[k]}"/></svg><h3>${n}</h3><p>${d}</p></div>`,
  )
  .join('')

$('stars').innerHTML = LEAGUES.map(({ name, kind, color }, i) => `<div><i style="--c:${color};--s:${56 - i * 7}px"></i><b>${name}</b><small>${kind}</small></div>`)
  .reverse()
  .join('')

{
  const settled = (gap: number) => change({ rating: START, played: 100 }, START + gap, true)
  $('points').textContent = `Beat an equal for ${settled(0)} points. Beat somebody 200 points above you for ${settled(200)}, or 200 below for ${settled(-200)}. A loss to an equal costs what a win brings. Your first matches of a season count for more, up to ${change({ rating: START, played: 0 }, START, true)} points against an equal.`
  const sky = document.querySelector<SVGSVGElement>('#sky')!
  const names = ['Teal Narwhal', 'Amber Falcon', 'Pink Gecko', 'Silver Otter', 'Blue Hippopotamus', 'Red Panda', 'Lime Walrus', 'Golden Lemur', 'Coral Moose', 'Purple Zebra', 'Green Camel']
  const players = names.map((name, i) => ({ name, league: LEAGUES[Math.floor(i / 2.2)].name }))
  followWidth(sky, () => drawSky(sky, players, 31))
}

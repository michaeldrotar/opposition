import { dayName, eventOn, EVENTS } from '../core/calendar'
import { randoms } from '../core/sim'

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
    g = race(p, 7),
    v = [p, g, race(g, 2), 1 - (1 - p) ** 7]
  v.forEach((x, i) => {
    $('o' + i).textContent = x < 0.01 ? 'under 1%' : i === 3 && x > 0.99 ? 'over 99%' : Math.round(x * 100) + '%'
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

$('stars').innerHTML = [
  ['Proxima', 'Red dwarf', '#ff5a3c', 14],
  ['Arcturus', 'Orange', '#ff9a4d', 20],
  ['Sol', 'Yellow', '#ffd766', 26],
  ['Procyon', 'Pale yellow', '#fff3d0', 32],
  ['Vega', 'White', '#dfe8ff', 38],
  ['Rigel', 'Blue-white', '#a6c4ff', 46],
  ['Alnitak', 'Blue giant', '#6f9bff', 56],
]
  .map(([n, d, c, s]) => `<div><i style="--c:${c};--s:${s}px"></i><b>${n}</b><small>${d}</small></div>`)
  .join('')

{
  const r = randoms(31),
    names = ['Juno', 'Tamsin', 'Oriel', 'Bex', 'Kestrel', 'Pip', 'Nadir', 'Wren'],
    P = [
      [300, 92],
      [418, 150],
      [196, 168],
      [478, 72],
      [108, 88],
      [340, 232],
      [500, 236],
      [150, 252],
    ],
    col = ['#6f9bff', '#86abff', '#a6c4ff', '#c2d5ff', '#dfe8ff', '#dfe8ff', '#fff3d0', '#fff3d0']
  let h = '<defs><filter id="bl" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="7"/></filter></defs>'
  for (let i = 0; i < 150; i++) h += `<circle cx="${(r() * 600) | 0}" cy="${(r() * 320) | 0}" r="${(r() * 1.3 + 0.3).toFixed(1)}" fill="#cdd9ff" opacity="${(r() * 0.6 + 0.15).toFixed(2)}"/>`
  h += `<path d="M${[4, 2, 0, 1, 3].map((i) => P[i]).join('L')}M${P[2]}L${P[7]}M${P[0]}L${P[5]}L${P[6]}L${P[1]}" fill="none" stroke="#86abff" opacity=".4"/>`
  P.forEach(([x, y], i) => {
    const s = 10 - i * 0.85
    h += `<circle cx="${x}" cy="${y}" r="${s * 1.7}" fill="${col[i]}" filter="url(#bl)"/><circle cx="${x}" cy="${y}" r="${s * 0.7}" fill="#fff"/><text x="${x}" y="${y + 29}" text-anchor="middle" fill="#dfe6ff" font-size="16" font-family="Outfit Variable,sans-serif">${names[i]}</text>`
  })
  $('sky').innerHTML = h + '<text x="16" y="306" fill="#a3aed2" font-size="14" font-family="Outfit Variable,sans-serif">Sample season</text>'
}

const mini = (s: string) =>
  `<svg viewBox="0 0 200 124" fill="none" stroke-linecap="round"><path d="M0 4H200M0 120H200" stroke="#6fa4ea" stroke-width="2"/><path d="M100 8V118" stroke="#6fa4ea" stroke-dasharray="7 7" opacity=".5"/>${s}</svg>`
const pad = (y: number, z: number) => `<path d="M8 ${y}v26" stroke="#b9d2ff" stroke-width="5"/><path d="M192 ${z}v26" stroke="#ffe2b4" stroke-width="5"/>`,
  bl = (x: number, y: number, c = '#fff') => `<circle cx="${x}" cy="${y}" r="9" fill="${c}" opacity=".3"/><circle cx="${x}" cy="${y}" r="4.5" fill="#fff"/>`,
  pt = (d: string, c = '#5cf0c6') => `<path d="${d}" stroke="${c}" stroke-width="2.5"/>`
$('days').innerHTML = [
  [
    'Twin wells',
    'Two dark stars bend every shot.',
    pad(20, 70) + `<g fill="#000" stroke="#ffb65c" stroke-width="1.5"><circle cx="70" cy="78" r="11"/><circle cx="132" cy="42" r="11"/></g>` + pt('M12 32C50 40 40 100 80 98S110 20 138 22S160 70 176 78') + bl(176, 78),
  ],
  [
    'Long night',
    'Only the ball gives light.',
    `<rect width="200" height="124" fill="#010205"/><circle cx="118" cy="62" r="42" fill="#1b4b52" opacity=".45"/><circle cx="118" cy="62" r="24" fill="#4aa39c" opacity=".35"/>` + bl(118, 62),
  ],
  ['Open sky', 'No walls. Out the top, in at the bottom.', `<path d="M0 4H200M0 120H200" stroke="#07131c" stroke-width="4"/>` + pad(60, 56) + pt('M12 72L78 0M78 124L132 64') + bl(132, 64)],
  [
    'Meteor shower',
    'Small balls rain in. Return what you can.',
    pad(48, 40) +
      [
        [60, 30],
        [90, 84],
        [128, 26],
        [150, 96],
        [116, 58],
      ]
        .map(([x, y]) => pt(`M${x - 24} ${y - 12}L${x} ${y}`, '#ffb65c') + bl(x, y))
        .join(''),
  ],
  ['Low gravity', 'Everything arcs.', pad(76, 66) + pt('M12 88Q92 -44 182 78') + bl(98, 20)],
  ['Heavy legs', 'Half the stamina, twice the bursts.', pad(80, 20) + `<path d="M8 74V22" stroke="#ffb65c" stroke-width="5" opacity=".45" stroke-dasharray="1 9"/>` + pt('M186 32L24 88', '#ffb65c') + bl(60, 75)],
  [
    'Snowball',
    'The ball grows with every hit.',
    pad(40, 60) +
      [
        [40, 58, 4],
        [76, 40, 7],
        [116, 66, 11],
        [156, 78, 16],
      ]
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e6f2ff" opacity="${0.35 + r / 28}"/>`)
        .join(''),
  ],
  [
    'Moving net',
    'The centre line drifts, and power-ups go with it.',
    `<path d="M100 8V118" stroke="#07131c" stroke-width="4"/><path d="M58 8V118" stroke="#6fa4ea" stroke-dasharray="7 7"/><path d="M96 62H68m6-6l-6 6l6 6" stroke="#6fa4ea" stroke-width="2"/>` +
      pad(30, 60) +
      `<circle cx="58" cy="90" r="9" stroke="#b373ff" stroke-width="2"/>` +
      bl(140, 48),
  ],
]
  .map(([n, d, s]) => `<div>${mini(s)}<h3>${n}</h3><p>${d}</p></div>`)
  .join('')

const R = randoms(9),
  many = (n: number, f: (x: number, y: number, r: number, i: number) => string) => [...Array(n)].map((_, i) => f(R() * 240, R() * 170, R(), i)).join('')
$('ev').innerHTML = [
  [
    'Eclipse',
    'Halloween',
    'The moon crosses the court and hides whatever passes behind it.',
    'Earn a paddle with a corona',
    `<defs><radialGradient id="e"><stop offset=".55" stop-color="#ffb65c"/><stop offset=".7" stop-color="#e0561c" stop-opacity=".6"/><stop offset="1" stop-color="#e0561c" stop-opacity="0"/></radialGradient></defs><rect width="240" height="170" fill="#170a08"/>` +
      many(30, (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd9a0" opacity=".6"/>`) +
      `<circle cx="120" cy="82" r="78" fill="url(#e)"/><circle cx="120" cy="82" r="44" fill="#080303"/><path d="M14 40v46" stroke="#ffb65c" stroke-width="6" stroke-linecap="round"/><path d="M226 90v46" stroke="#ffe2b4" stroke-width="6" stroke-linecap="round"/><circle cx="190" cy="112" r="5" fill="#fff"/>`,
  ],
  [
    'First snow',
    'Christmas',
    'Snow settles where the ball has not been. Deep drifts slow it down.',
    'Earn an aurora trail',
    `<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#0a1d3c"/><stop offset="1" stop-color="#2d5f86"/></linearGradient></defs><rect width="240" height="170" fill="url(#a)"/><path d="M0 60C50 10 90 70 140 34S210 40 240 14V44C200 74 170 60 130 74S40 60 0 96Z" fill="#5cf0c6" opacity=".35"/><path d="M0 84C60 40 110 92 160 58S220 60 240 44V60C200 86 160 84 120 98S40 92 0 112Z" fill="#b995ff" opacity=".3"/><path d="M0 142C40 122 74 150 120 138S200 126 240 144V170H0Z" fill="#eef6ff"/><path d="M0 156C60 140 130 166 240 150V170H0Z" fill="#bcd6ee"/>` +
      many(44, (x, y, r) => `<circle cx="${x}" cy="${y * 0.85}" r="${r * 2 + 0.7}" fill="#fff" opacity=".85"/>`),
  ],
  [
    'Midnight',
    'New Year',
    'Every hit sets off a firework, bigger as the rally grows.',
    'Earn a firework score burst',
    `<rect width="240" height="170" fill="#0b0a24"/>` +
      (
        [
          [78, 62, 44, '#ff86c6'],
          [170, 48, 34, '#5cf0c6'],
          [146, 118, 28, '#ffd766'],
        ] as [number, number, number, string][]
      )
        .map(([x, y, r, c]) =>
          [...Array(16)]
            .map((_, i) => {
              const a = (i * Math.PI) / 8,
                k = r * (i % 2 ? 1 : 0.8)
              return `<path d="M${x + Math.cos(a) * k * 0.3} ${y + Math.sin(a) * k * 0.3}L${x + Math.cos(a) * k} ${y + Math.sin(a) * k}" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/><circle cx="${x + Math.cos(a) * k * 1.2}" cy="${y + Math.sin(a) * k * 1.2}" r="1.8" fill="#fff"/>`
            })
            .join(''),
        )
        .join('') +
      `<path d="M40 170Q46 110 76 74" stroke="#ff86c6" stroke-width="2" fill="none" opacity=".5"/>`,
  ],
  [
    'Perseids',
    'Mid-August',
    'Meteors streak across the court. Hit one and it becomes your ball.',
    'Earn a meteor ball',
    `<defs><linearGradient id="p" x2="0" y2="1"><stop stop-color="#0a0f33"/><stop offset="1" stop-color="#4a3570"/></linearGradient><linearGradient id="q" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect width="240" height="170" fill="url(#p)"/>` +
      many(50, (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 1.2}" fill="#fff" opacity=".7"/>`) +
      [
        [150, 14, 92],
        [214, 40, 70],
        [96, 30, 56],
        [232, 92, 64],
      ]
        .map(([x, y, l]) => `<path d="M${x} ${y}l${-l} ${l * 0.62 - 1}l1 2.6z" fill="url(#q)"/><circle cx="${x - l}" cy="${y + l * 0.62}" r="3" fill="#fff"/>`)
        .join('') +
      `<path d="M0 170V146L40 128L82 150L130 122L176 148L240 126V170Z" fill="#120d26"/>`,
  ],
]
  .map(([n, w, d, c, s]) => {
    const real = EVENTS.find((e) => e.name === n)
    const when = !real ? `${w} · Idea` : `${w} · ${dayName(real.from)} to ${dayName(real.to)}`
    return `<article${real ? ' class="real"' : ''}><svg viewBox="0 0 240 170">${s}</svg><div><h3>${n}</h3><small>${when}</small><p>${d}</p><small>${c}</small>${real && eventOn() === real ? '<a href="/play">On now. Play it</a>' : ''}</div></article>`
  })
  .join('')

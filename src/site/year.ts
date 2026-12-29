import { now } from '../core/now'
import { randoms } from '../core/sim'
import { COSMETICS, partsOf, ruleOf, startOf, weekOf, type Cosmetic } from '../core/weekly'

/** The weeks to come. A row opens to show a match by its rules, and only the open one is played. */
const dice = randoms(9)
const many = (n: number, f: (x: number, y: number, r: number) => string) => [...Array(n)].map(() => f(dice() * 240, dice() * 170, dice())).join('')
/** What a holiday looks like, by what it gives. */
const ART: Record<Cosmetic, string> = {
  corona:
    `<defs><radialGradient id="e"><stop offset=".55" stop-color="#ffb65c"/><stop offset=".7" stop-color="#e0561c" stop-opacity=".6"/><stop offset="1" stop-color="#e0561c" stop-opacity="0"/></radialGradient></defs><rect width="240" height="170" fill="#170a08"/>` +
      many(30, (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd9a0" opacity=".6"/>`) +
      `<circle cx="120" cy="82" r="78" fill="url(#e)"/><circle cx="120" cy="82" r="44" fill="#080303"/><path d="M14 40v46" stroke="#ffb65c" stroke-width="6" stroke-linecap="round"/><path d="M226 90v46" stroke="#ffe2b4" stroke-width="6" stroke-linecap="round"/><circle cx="190" cy="112" r="5" fill="#fff"/>`,
  aurora:
    `<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#0a1d3c"/><stop offset="1" stop-color="#2d5f86"/></linearGradient></defs><rect width="240" height="170" fill="url(#a)"/><path d="M0 60C50 10 90 70 140 34S210 40 240 14V44C200 74 170 60 130 74S40 60 0 96Z" fill="#5cf0c6" opacity=".35"/><path d="M0 84C60 40 110 92 160 58S220 60 240 44V60C200 86 160 84 120 98S40 92 0 112Z" fill="#b995ff" opacity=".3"/><path d="M0 142C40 122 74 150 120 138S200 126 240 144V170H0Z" fill="#eef6ff"/><path d="M0 156C60 140 130 166 240 150V170H0Z" fill="#bcd6ee"/>` +
      many(44, (x, y, r) => `<circle cx="${x}" cy="${y * 0.85}" r="${r * 2 + 0.7}" fill="#fff" opacity=".85"/>`),
  firework:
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
  meteor:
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
}
const HUE: Record<Cosmetic, string> = { corona: '#ff9a4d', aurora: '#5cf0c6', firework: '#ff86c6', meteor: '#b3a6ff' }

const DAY = 86_400_000
const day = (time: number, look: Intl.DateTimeFormatOptions) => new Date(time).toLocaleDateString('en-US', { timeZone: 'UTC', ...look })
const month = (week: number) => day(startOf(week), { month: 'long', year: 'numeric' })
/** Such as `Jan 4 – 10` or `Jan 25 – Feb 1`. */
const dates = (week: number) => {
  const [from, to] = [startOf(week), startOf(week) + 6 * DAY]
  const [a, b] = [from, to].map((time) => day(time, { month: 'short' }))
  return `${a} ${day(from, { day: 'numeric' })} – ${a === b ? '' : `${b} `}${day(to, { day: 'numeric' })}`
}

const icon = (lines: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${lines}</svg>`
const part = (name: string, does: string, look = '') => `<div${look}><dt>${name}</dt><dd>${does}</dd></div>`
const FIRST = weekOf(now())
function row(week: number) {
  const rule = ruleOf(week)
  const holiday = 'cosmetic' in rule ? rule : undefined
  const reward = holiday && COSMETICS[holiday.cosmetic]
  const { mutators, also } = partsOf(rule)
  const on = week === FIRST
  return `<li class="${on ? 'now ' : ''}${holiday ? 'holiday' : ''}"${holiday ? ` style="--c:${HUE[holiday.cosmetic]}"` : ''}>
    <details name="week" data-week="${week}">
      <summary>${holiday ? `<svg viewBox="0 0 240 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[holiday.cosmetic]}</svg>` : ''}
        <time datetime="${new Date(startOf(week)).toISOString().slice(0, 10)}">${dates(week)}</time>
        <b>${rule.name}${holiday ? '' : mutators.map((mutator) => icon(mutator.icon)).join('')}${on ? ' <small>This week</small>' : ''}</b>
        <span>${rule.about}</span>${holiday ? `
        <small>${holiday.season}. Earns the ${reward!.name.toLowerCase()}.</small>` : ''}
      </summary>
      <div class="look">
        <figure></figure>
        <dl>${holiday ? part(rule.name, `${rule.about} ${holiday.more}`) : ''}${mutators.map(({ name, about, icon: lines }) => part(`${icon(lines)}${name}`, about)).join('')}${also.length ? part(mutators.length || holiday ? 'Also' : 'What changes', `${also.join('. ')}.`) : ''}${reward ? part(reward.name, `Yours to keep, once you finish a match. ${reward.about}`, ' class="gift"') : ''}</dl>
      </div>
    </details>${on ? '<a href="/play?weekly">Play it now</a>' : ''}
  </li>`
}

const weeks = Array.from({ length: 52 }, (_, i) => FIRST + i)
const list = document.getElementById('weeks')!
list.innerHTML = [...new Set(weeks.map(month))].map((name) => `<section><h4>${name}</h4><ul>${weeks.filter((week) => month(week) === name).map(row).join('')}</ul></section>`).join('')
document.getElementById('this-week')!.innerHTML = `This week it’s ${ruleOf(FIRST).name}. <a href="/play?weekly">Play it now</a>`

/** The row that is open. */
let open: HTMLDetailsElement | null = null
let stop = () => {}
/** Without WebGL 2 there is only the text. */
let able = typeof WebGL2RenderingContext !== 'undefined'
const alone = () => { stop(); able = false; list.classList.add('alone') }
if (!able) alone()

async function look(row: HTMLDetailsElement) {
  try {
    const live = await import('./live')
    if (open !== row || !able) return
    stop = live.stop
    live.show(row.querySelector('figure')!, ruleOf(Number(row.dataset.week)), alone)
  } catch { alone() }
}
for (const row of list.querySelectorAll('details')) {
  row.addEventListener('toggle', () => {
    if (row.open === (open === row)) return
    stop()
    // Browsers that know what `name` does have closed the last one already.
    if (row.open && open) open.open = false
    open = row.open ? row : null
    if (open && able) void look(row)
  })
  // It stays where it was clicked when one further up closes.
  row.firstElementChild!.addEventListener('click', () => {
    const { top } = row.getBoundingClientRect()
    requestAnimationFrame(() => scrollBy({ top: row.getBoundingClientRect().top - top, behavior: 'instant' }))
  })
}

/** Plays the bots against each other, to check that each one is a fair step up from the one before. */
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { Bot, LEVELS } from '../src/core/bots'
import { Match } from '../src/core/sim'

const GAMES = Number(process.argv[2] ?? 200)
function duel(a: number, b: number) {
  const out = { wins: 0, points: [0, 0], ticks: 0, best: 0, hits: 0, shots: {} as Record<string, number> }
  for (let s = 0; s < GAMES; s++) {
    // Swap ends, so that neither side gains from where it stands.
    const swap = s % 2
    const m = new Match(s * 7919 + a * 31 + b)
    const l = new Bot(LEVELS[swap ? b : a], 0, s * 3 + 1)
    const r = new Bot(LEVELS[swap ? a : b], 1, s * 3 + 2)
    while (m.winner === null && m.tick < 60 * 1200) {
      m.step(l.think(m), r.think(m))
      for (const e of m.events) if (e.type === 'hit') { out.hits++; out.shots[e.kind] = (out.shots[e.kind] ?? 0) + 1 }
      m.events.length = 0
    }
    out.points[0] += m.score[swap]
    out.points[1] += m.score[1 - swap]
    if (m.winner === swap) out.wins++
    out.ticks += m.tick
    out.best = Math.max(out.best, m.best)
  }
  const total = out.points[0] + out.points[1]
  const mix = Object.entries(out.shots).map(([k, n]) => `${k} ${Math.round((100 * n) / out.hits)}%`).join(' ')
  return `${LEVELS[a].name.padEnd(9)} v ${LEVELS[b].name.padEnd(9)} wins ${String(Math.round((100 * out.wins) / GAMES)).padStart(3)}%  points ${String(Math.round((100 * out.points[0]) / total)).padStart(3)}%  ${(out.ticks / GAMES / 60).toFixed(0).padStart(4)}s  ${(out.hits / total).toFixed(1)} hits a point  ${mix}`
}
const [, , , pair] = process.argv
if (pair) console.log(duel(+pair[0], +pair[1]))
else {
  // Each pairing is a process of its own, a few at a time.
  const pairs = ['10', '21', '32', '43', '54', '65', '20', '42', '64', '60', '33']
  const lines: string[] = []
  const run = promisify(execFile)
  const work = async () => {
    for (let p = pairs.shift(); p; p = pairs.shift()) {
      const { stdout } = await run(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), String(GAMES), p])
      lines.push(`${p}${stdout}`)
    }
  }
  await Promise.all([1, 2, 3, 4].map(work))
  for (const l of lines.sort((a, b) => +a[0] - +b[0])) process.stdout.write(l.slice(2))
}

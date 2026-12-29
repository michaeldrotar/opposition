/** Pairs of bots play Together, to see how long a rally lasts at every level, and with the bot that is everybody's partner. */
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { Bot, LEVELS, PARTNER } from '../src/core/bots'
import { TOGETHER } from '../src/core/custom'
import { Match, TICK } from '../src/core/sim'

const RUNS = Number(process.argv[2] ?? 200)
function runs(a: number, b: number) {
  const all = Array.from({ length: RUNS }, (_, s) => {
    const m = new Match(s * 7919 + a * 31 + b, { custom: TOGETHER })
    const bots = [new Bot(LEVELS[a], 0, s * 3 + 1), new Bot(LEVELS[b], 1, s * 3 + 2)]
    while (m.winner === null && m.tick < 60 * 1200) m.step(bots[0].think(m), bots[1].think(m))
    return { hits: m.rally, seconds: Math.round(m.tick * TICK), missed: m.winner === null ? -1 : 1 - m.winner }
  })
  const at = (key: 'hits' | 'seconds') => {
    const sorted = all.map((r) => r[key]).sort((x, y) => x - y)
    return [0.1, 0.5, 0.9, 1].map((q) => String(sorted[Math.min(RUNS - 1, Math.floor(q * RUNS))]).padStart(4)).join(' ')
  }
  return `${LEVELS[a].name.padEnd(9)} + ${LEVELS[b].name.padEnd(9)} hits ${at('hits')}   seconds ${at('seconds')}   ended by the second ${Math.round((100 * all.filter((r) => r.missed === 1).length) / RUNS)}%`
}
const [, , , pair] = process.argv
if (pair) console.log(runs(+pair[0], +pair[1]))
else {
  // Each pair is a process of its own, a few at a time.
  const pairs = [...LEVELS.map((_, i) => `${i}${i}`), ...LEVELS.slice(0, -1).map((_, i) => `${i}${PARTNER}`)]
  const lines: string[] = []
  const queue = [...pairs.keys()].reverse()
  const run = promisify(execFile)
  const work = async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) lines[i] = (await run(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), String(RUNS), pairs[i]])).stdout
  }
  await Promise.all([1, 2, 3].map(work))
  console.log('For each pair: the worst tenth, the middle, the best tenth and the longest')
  process.stdout.write(lines.join(''))
}

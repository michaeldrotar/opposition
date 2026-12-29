/**
 * Records the videos, by replaying moments from matches between bots in the real game.
 *   npm i --no-save playwright ffmpeg-static
 *   npm run media              records every film to public/media, each with a still picture
 *   npm run media -- pros      records only that one
 *   npm run media -- find 6 6  lists moments worth showing from matches between two levels, 0 to 6
 * Uses the installed Chrome. New rules or bots play out differently: find new moments and put them in FILMS.
 */
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Bot, LEVELS } from '../src/core/bots'
import { Match, Tape, TICK, trace, type MatchEvent } from '../src/core/sim'

/** `bots` are the levels on the left and right, `from` is a tick of the match, and `color` is what the right side wears. */
interface Shot { seed: number; bots: [number, number]; from: number; secs: number; color: string }
/** `still` is the second of the film that its picture shows. */
interface Film { size: { width: number; height: number }; fps: 30 | 60; crf: number; still: number; shots: Shot[] }
const DEMO: Shot[] = [
  // Two curving Comets.
  { seed: 146, bots: [5, 6], from: 4444, secs: 2.5, color: '#ff6a4a' },
  // A Stall brakes in front of the other paddle.
  { seed: 1014, bots: [5, 6], from: 4690, secs: 2.6, color: '#ffd766' },
  // A burst across the whole court to save the second ball.
  { seed: 208, bots: [6, 6], from: 2798, secs: 2.1, color: '#ff8fce' },
  // Comets off the walls, corner to corner.
  { seed: 357, bots: [6, 5], from: 8952, secs: 2.5, color: '#5fe08a' },
  // Split.
  { seed: 77, bots: [6, 5], from: 7885, secs: 2.3, color: '#ff9a4d' },
  // The last point, at 6:6.
  { seed: 505, bots: [6, 5], from: 10965, secs: 2.1, color: '#b98aff' },
]
/** The best of the pros, for the front page. */
const PROS: Shot[] = [
  // Comet answers Comet.
  { seed: 175, bots: [6, 6], from: 8419, secs: 2.5, color: '#ffb65c' },
  // A Stall stops dead in front of the other paddle.
  { seed: 278, bots: [6, 6], from: 1046, secs: 2.4, color: '#ff8fce' },
  // A burst across the court, straight into a Stall.
  { seed: 82, bots: [6, 6], from: 1531, secs: 2.4, color: '#5fe08a' },
  // A save, then a fight at close range.
  { seed: 173, bots: [6, 6], from: 6738, secs: 2.5, color: '#ff6a4a' },
  // Three Comets in a row.
  { seed: 82, bots: [6, 6], from: 3577, secs: 2.5, color: '#ffd766' },
  // Another save across the whole court.
  { seed: 219, bots: [6, 6], from: 7452, secs: 2.4, color: '#b98aff' },
  // Split, with a Comet and a Stall in the air.
  { seed: 260, bots: [6, 6], from: 1171, secs: 2.5, color: '#ff9a4d' },
  // The last point, at 6:6.
  { seed: 183, bots: [6, 6], from: 7110, secs: 2.5, color: '#ff6a4a' },
]

const FILMS: Record<string, Film> = {
  demo: { size: { width: 960, height: 540 }, fps: 30, crf: 23, still: 0, shots: DEMO },
  pros: { size: { width: 1280, height: 720 }, fps: 60, crf: 25, still: 1.5, shots: PROS },
}
const OUT = fileURLToPath(new URL('../public/media/', import.meta.url))

function players(seed: number, bots: [number, number]) {
  const [a, b] = bots.map((level, side) => new Bot(LEVELS[level], side as 0 | 1, seed * 3 + side + 1))
  return (m: Match) => [a.think(m), b.think(m)] as const
}

/** Play a match up to the end of a shot. `points` is how many were over when the shot's rally began. */
function play({ seed, bots, from, secs }: Shot) {
  const tape = new Tape(seed)
  const m = tape.start()
  const think = players(seed, bots)
  let points = 0
  while (m.tick < from + secs / TICK && m.winner === null) {
    tape.record(m, ...think(m))
    if (m.tick === from) points = m.score[0] + m.score[1]
  }
  // Time to see the last point.
  for (let i = 0; i < 120; i++) tape.inputs.push(tape.inputs[tape.inputs.length - 1])
  return { inputs: tape.inputs, points }
}

async function record(name: string, { size, fps, crf, still, shots }: Film) {
  // @ts-ignore Installed only when recording.
  const { chromium } = await import('playwright')
  // @ts-ignore
  const ffmpeg: string = (await import('ffmpeg-static')).default
  const { createServer } = await import('vite')
  const run = (args: string[]) => {
    const p = spawn(ffmpeg, ['-y', '-loglevel', 'error', ...args], { stdio: ['pipe', 'inherit', 'inherit'] })
    return { in: p.stdin, done: new Promise<void>((ok, no) => p.on('close', (code) => (code ? no(new Error(`ffmpeg ended with ${code}`)) : ok()))) }
  }
  mkdirSync(OUT, { recursive: true })
  const server = await createServer({ logLevel: 'error', server: { port: 5392, hmr: false, watch: null } })
  await server.listen()
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
  try {
    const video = run([
      '-f', 'image2pipe', '-framerate', `${fps}`, '-c:v', 'png', '-i', '-',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:v', 'libx264', '-preset', 'veryslow', '-crf', `${crf}`, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${OUT}${name}.mp4`,
    ])
    for (const shot of shots) {
      // Smaller than the video, so that the score can be read when the video is small.
      const p = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2 })
      p.on('pageerror', (e: Error) => console.error(e.message))
      // The clock starts somewhere else for every shot, so that each has clouds of its own.
      await p.addInitScript(`{
        window.__name = (f) => f // tsx names functions with a helper the page lacks
        localStorage.setItem('opposition', '{"sound":false}')
        let now = ${shot.seed * 1000}, waiting = [], dice = 1
        performance.now = () => now
        Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647
        window.requestAnimationFrame = (f) => waiting.push(f)
        // The visit counter asks for frames too, before or after the game.
        // Chance starts again for each of them, because loading the page uses it up at its own pace.
        window.frame = () => { now += 1000 / 60; for (const f of waiting.splice(0)) { dice = 1 + Math.round(now); f(now) } }
      }`)
      await p.goto(`${server.resolvedUrls!.local[0]}play?dev`)
      await p.addStyleTag({ content: '#ui{display:none!important}' })
      await p.waitForFunction('window.op && document.fonts.ready.then(() => true)')
      await p.evaluate(({ seed, color, from, inputs, points, size, fps }: any) => {
        const { op, frame } = window as any
        // Without the menu bar, the court has the whole picture.
        Object.defineProperty(op.gfx, 'free', { get: () => ({ left: 0, top: 0, right: innerWidth, bottom: innerHeight }), set() {} })
        op.begin(0)
        op.court.foe = [1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2)
        Object.assign(op.tape, { seed, inputs })
        const press = (does: string) => {
          const b = document.createElement('button')
          b.dataset.do = does
          document.getElementById('ui')!.append(b)
          b.click()
          b.remove()
        }
        press('replay')
        // Two points can fall at once.
        while (op.match.score[0] + op.match.score[1] < points) press('skip')
        while (op.match.tick < from) frame()
        const out = Object.assign(document.createElement('canvas'), size)
        const g = out.getContext('2d')!
        g.imageSmoothingQuality = 'high'
        ;(window as any).shoot = () => {
          // The canvas can only be read in the task that drew it.
          frame()
          for (const id of ['view', 'over']) g.drawImage(document.getElementById(id) as HTMLCanvasElement, 0, 0, out.width, out.height)
          const png = out.toDataURL('image/png')
          if (fps === 30) frame()
          return png
        }
      }, { ...shot, ...play(shot), size, fps })
      for (let left = Math.round(shot.secs * fps); left > 0; left -= 10) {
        const list: string[] = await p.evaluate((n: number) => Array.from({ length: n }, () => (window as any).shoot()), Math.min(10, left))
        for (const d of list) video.in.write(Buffer.from(d.split(',')[1], 'base64'))
      }
      await p.close()
      console.log(`${shot.seed} from ${shot.from}`)
    }
    video.in.end()
    await video.done
    await run(['-ss', `${still}`, '-i', `${OUT}${name}.mp4`, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709:out_color_matrix=bt601:out_range=pc', '-q:v', '2', `${OUT}${name}.jpg`]).done
  } finally {
    await browser.close()
    await server.close()
  }
}

/** The best moments of each kind in some matches between two bots. `from` is a second before the moment. */
function find(bots: [number, number]) {
  const found: Record<string, { score: number; text: string }[]> = { curve: [], stall: [], save: [], split: [], point: [] }
  for (let seed = 0; seed < 300; seed++) {
    const m = new Match(seed)
    const think = players(seed, bots)
    const log: { events: MatchEvent[]; y: number[]; balls: number; serving: boolean }[] = []
    const keep: [kind: string, tick: number, worth: number][] = []
    while (m.winner === null && m.tick < 300 / TICK) {
      m.step(...think(m))
      const events = m.events.splice(0)
      log.push({ events, y: m.p.map((p) => p.y), balls: m.balls.length, serving: m.wait > 0 })
      for (const e of events) {
        if (e.type === 'hit') {
          const ball = m.balls.find((b) => b.x === e.x && b.y === e.y)
          if (ball) keep.push(['curve', m.tick, Math.abs(trace(ball).y - trace(ball, true).y) * 2])
          if (e.kind === 'stall') keep.push(['stall', m.tick, 1])
          const burst = log.slice(-30).find((l) => l.events.some((b) => b.type === 'burst' && b.who === e.who))
          if (burst) keep.push(['save', m.tick, Math.abs(burst.y[e.who] - m.p[e.who].y) * 3])
        }
        if (e.type === 'mote' && e.kind === 'split') keep.push(['split', m.tick, m.balls.length])
        if (e.type === 'over') keep.push(['point', m.tick, Math.min(...m.score) / 2])
      }
    }
    for (const [kind, tick, worth] of keep) {
      const from = tick - 60
      const part = log.slice(from, from + 150)
      if (from < 0 || part.some((l) => l.serving) || (kind !== 'point' && part.some((l) => l.events.some((e) => e.type === 'point')))) continue
      const hits = part.flatMap((l) => l.events).filter((e) => e.type === 'hit')
      // Both paddles should have something to do.
      const moved = Math.min(...[0, 1].map((i) => part.reduce((sum, l, k) => sum + (k ? Math.abs(l.y[i] - part[k - 1].y[i]) : 0), 0)))
      const score = worth + hits.length * 0.4 + hits.filter((e) => e.kind === 'comet' || e.kind === 'stall').length * 0.5 + Math.min(1, moved)
      found[kind].push({ score, text: `{ seed: ${seed}, bots: [${bots}], from: ${from} }  ${hits.map((e) => e.kind).join(' ')}` })
    }
  }
  for (const [kind, list] of Object.entries(found)) {
    console.log(kind)
    for (const f of list.sort((a, b) => b.score - a.score).slice(0, 8)) console.log(`  ${f.text}`)
  }
}

const [, , only, a = 6, b = 6] = process.argv
if (only === 'find') find([+a, +b])
else for (const [name, film] of Object.entries(FILMS)) if (!only || only === name) await record(name, film)

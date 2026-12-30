import { expect, it, vi } from 'vitest'
import type { Sound } from '../src/audio/sound'
import { Bot, LEVELS } from '../src/core/bots'
import { randoms, Match } from '../src/core/sim'
import { Gfx } from '../src/gfx/gfx'
import { Court } from '../src/play/court'

/** The same as in perf/scenes.js. */
const BUSY = 'points:15, stars:twin, light:ball, zones:slow, twister:on, meteors:on, shields:on'

/** What the game asks of the graphics card and of the canvas for text in a scene of 40 seconds, on average in a frame. */
function work({ custom = '', bots = [6, 6], dim = 1, paused = false } = {}) {
  const dice = randoms(2027)
  vi.spyOn(Math, 'random').mockImplementation(dice)
  vi.stubGlobal('devicePixelRatio', 2)
  vi.stubGlobal('document', { fonts: { addEventListener() {} } })
  const count = { draws: 0, shapes: 0, settings: 0, words: 0 }
  const fonts = new Set<string>()
  /** Has every method, which does nothing but count. */
  const counts = (methods: Record<string, (...args: any[]) => void>) => new Proxy({} as Record<string, unknown>, { get: (own, name: string) => own[name] ?? ((...args: unknown[]) => methods[name]?.(...args) ?? {}) })
  const settings = Object.fromEntries(['uniform1f', 'uniform1i', 'uniform2f', 'uniform3f', 'uniform4f', 'uniform4fv', 'useProgram', 'bindTexture', 'bindFramebuffer', 'bufferSubData'].map((name) => [name, () => { count.settings++ }]))
  const gl = counts({ ...settings, drawArrays: () => { count.draws++ }, drawArraysInstanced: (...args) => { count.draws++; count.shapes += args[3] } })
  const text = counts({ fillText: () => { count.words++; fonts.add(text.font as string) } })
  const canvas = (context: unknown) => ({ clientWidth: 1728, clientHeight: 1117, style: {}, getContext: () => context }) as unknown as HTMLCanvasElement
  const gfx = new Gfx(canvas(gl), canvas(text))
  gfx.free = { left: 0, top: 52, right: 1728, bottom: 1073 }
  const court = new Court(counts({}) as unknown as Sound)
  const match = new Match(2027, { custom })
  const players = bots.map((level, side) => new Bot(LEVELS[level], side as 0 | 1, side))
  const SECONDS = 40
  for (let frame = 0; frame < 60 * SECONDS; frame++) {
    if (match.winner === null && !(paused && frame > 60)) {
      match.step(players[0].think(match), players[1].think(match))
      court.hear(match, match.events.splice(0))
    }
    court.update(match, 1, paused && frame > 60 ? 0 : 1 / 60)
    gfx.begin(frame / 60)
    court.draw(gfx, match, 1, dim)
    gfx.end()
  }
  vi.restoreAllMocks()
  const each = (all: number) => all / (60 * SECONDS)
  return { draws: each(count.draws), shapes: each(count.shapes), settings: each(count.settings), words: each(count.words), fonts: fonts.size }
}

/** A little above what it takes now. Raise a limit only for something that is worth the work. */
it.each([
  ['the main menu', { bots: [5, 4], dim: 0.85 }, { shapes: 210, words: 2 }],
  ['a match', {}, { shapes: 210, words: 2 }],
  ['the busiest match', { custom: BUSY }, { shapes: 500, words: 2.7 }],
  ['a paused match', { dim: 0.35, paused: true }, { shapes: 165, words: 0.01 }],
])('%s is no more work to draw than it was', (_, scene, limits) => {
  const all = work(scene)
  for (const [what, limit] of Object.entries({ draws: 16, settings: 80, fonts: 5, ...limits })) expect(all[what as keyof typeof all], what).toBeLessThanOrEqual(limit)
})

import type { Ball } from './sim'

/** What only Starlings has: eggs like small planets, which a ball bounces off and cracks. */
export interface Egg {
  id: number
  x: number; y: number
  cracks: number
  /** Until this many ticks after the serve, it is only on its way, and balls fly through it. */
  from: number
}
/** `now` is in ticks since the serve. */
export interface Nest { eggs: Egg[]; now: number }

/** How big an egg is, how often it can be hit, and how much of a ball counts when it touches one. */
export const EGG = 0.078
const TOUGH = 2
const TOUCH = 0.0135
/** Seconds until two more are there, once no more than this many are left, and how long they can be seen before they are solid. */
const FEW = 1
const LAY = 5
const EARLY = 90
/** The eggs that a serve begins with. */
const FIRST = 4
/** However it bounces, a ball gets on along the court at least this fast. */
const ALONG = 0.6
/** How much longer each starling makes a paddle, and how many can sit on one. */
export const GROWTH = 0.2
export const FLOCK = 3

/** One for each player, as far from one as the other is from the other. */
function pair(eggs: Egg[], tide: 1 | -1, from: number, id: number, rnd: () => number): Egg[] {
  for (let i = 0; i < 12; i++) {
    const x = (0.24 + 0.3 * rnd()) * tide
    const y = (2 * rnd() - 1) * 0.43
    const two = [{ id, x, y, cracks: 0, from }, { id: id + 1, x: -x, y: -y, cracks: 0, from }]
    if (two.every((a) => eggs.every((b) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) > 0.05))) return [...eggs, ...two]
  }
  return eggs
}
export function laid(tide: 1 | -1, rnd: () => number): Nest {
  let eggs: Egg[] = []
  while (eggs.length < FIRST) eggs = pair(eggs, tide, 0, eggs.length, rnd)
  return { eggs, now: 0 }
}
/** A tick later. New eggs come when there are few, so that a long rally never runs out of them. */
export function later({ eggs, now }: Nest, tide: 1 | -1, rnd: () => number): Nest {
  now++
  if (eggs.length <= FEW && now % (LAY * 60) === 0) eggs = pair(eggs, tide, now + EARLY, 1000 + now, rnd)
  return { eggs, now }
}

/** Let a ball bounce off the egg that it ran into in the last tick, if any, and return that egg. It loses its spin. `ahead`: how many ticks from now this is. */
export function bounce(b: Ball, { eggs, now }: Nest, ahead = 0): Egg | null {
  const r = EGG + TOUCH + b.r
  const [mx, my] = [b.x - b.px, b.y - b.py]
  const a = mx * mx + my * my
  let first = 1
  let hit: Egg | null = null
  for (const egg of eggs) {
    if (egg.from > now + ahead) continue
    const [fx, fy] = [b.px - egg.x, b.py - egg.y]
    const h = fx * mx + fy * my
    const c = fx * fx + fy * fy - r * r
    // Whatever is inside already flies out.
    if (c < 0 || h >= 0 || h * h < a * c) continue
    const s = (-h - Math.sqrt(h * h - a * c)) / a
    if (s <= first) { first = s; hit = egg }
  }
  if (!hit) return null
  b.x = b.px + mx * first
  b.y = b.py + my * first
  const [nx, ny] = [(b.x - hit.x) / r, (b.y - hit.y) / r]
  const into = b.dx * nx + b.dy * ny
  if (into < 0) { b.dx -= 2 * into * nx; b.dy -= 2 * into * ny }
  const long = Math.sqrt(b.dx * b.dx + b.dy * b.dy)
  b.dx /= long
  b.dy /= long
  if (Math.abs(b.dx) < ALONG) {
    b.dx = b.dx * b.dir < 0 ? -ALONG * b.dir : ALONG * b.dir
    b.dy = Math.sign(b.dy) * Math.sqrt(1 - ALONG * ALONG)
  }
  b.kind = 'set'
  b.bend = 0
  if (b.dx * b.dir < 0) {
    b.dir = b.dir > 0 ? -1 : 1
    b.back = !b.back
    b.dark = false
  }
  return hit
}
/** The eggs after one of them was hit. The last crack opens it. */
export const cracked = (eggs: Egg[], hit: Egg) => eggs.flatMap((egg) => (egg !== hit ? [egg] : egg.cracks + 1 < TOUGH ? [{ ...egg, cracks: egg.cracks + 1 }] : []))

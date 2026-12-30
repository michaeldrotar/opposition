import { chance, clamp, ease, lerp } from '../scenes'

/* The rally of Harvest, by the rules of the match: fruit is ripe two hits after it began to grow, a ball takes along what it flies through, and whoever wins the point gets all of it. It opens with a point that shows this to somebody who has never seen it. */

const BEAT = 1.25
const SERVE = 0.9
/** How long the fruit takes to whoever has won it, and until the next serve. */
const REST = 2.3
const FULL = 4
/** How close the ball comes, of the height of the court, which is about three times as wide. */
const REACH = 0.075
const WIDE = 3
/** How fast the first point goes, compared with the others. */
const SLOW = 0.7
/** The rally starts here, before the first serve, so that there is time to look around. */
export const START = -2

interface Spot { u: number; v: number }
export interface Plant extends Spot { kind: number; from: number; ripe: number; taken: number }
export interface Point { from: number; long: number; over: number; first: 0 | 1; hits: number[]; plants: Plant[]; won: Plant[]; who: 0 | 1 }

/** When each hit is, in seconds from the serve. */
const when = (i: number) => SERVE + i * BEAT
const sideOf = (p: Pick<Point, 'first'>, i: number) => ((p.first + i) % 2) as 0 | 1
type Course = Pick<Point, 'first' | 'hits'> & { seed: number }
/** Where the ball is: `u` from this player’s paddle, 0, to the other, 1, and `v` across, from -1 to 1. */
function flight({ first, hits, seed }: Course, t: number): Spot {
  if (t < SERVE) { const k = clamp((t - 0.25) / (SERVE - 0.25)); return { u: lerp(0.5, first, k), v: hits[0] * k } }
  const i = Math.min(hits.length - 2, Math.floor((t - SERVE) / BEAT))
  const k = Math.min(1.1, (t - when(i)) / BEAT)
  const bend = (chance(seed * 13 + i) - 0.5) * 0.7
  return { u: (first + i) % 2 ? 1 - k : k, v: lerp(hits[i], hits[i + 1], k) + bend * Math.sin(Math.min(1, k) * Math.PI) }
}

/** `hits` has the places of all hits, and at its end where the last shot gets past. `picks`: the shots that go through a fruit, and how far along that is. `grown`: the fruit is ripe before the serve. */
function point(seed: number, from: number, grown: boolean, first: 0 | 1, count: number, picks: [shot: number, k: number][]): Point & Course {
  // Each player meets the ball high and low by turns, so both have a way to go.
  const hits = Array.from({ length: count + 1 }, (_, i) => (Math.floor(i / 2) % 2 ? 1 : -1) * (seed % 2 ? 1 : -1) * (0.38 + 0.44 * chance(seed * 17 + i)))
  const course = { seed, first, hits }
  const plants = picks.map(([shot, k], i): Plant => ({ ...flight(course, when(shot + k)), kind: (seed * 2 + i * 3) % 5, from: grown ? -6 : Math.max(-1, shot - 3), ripe: 0, taken: Infinity }))
  for (const p of plants) p.ripe = when(p.from + 2)
  const won: Plant[] = []
  const over = when(count) + BEAT * 0.1
  for (let t = 0; t < over; t += 1 / 120) {
    const { u, v } = flight(course, t)
    for (const p of plants) if (won.length < FULL && t > p.ripe && p.taken === Infinity && Math.hypot((p.u - u) * WIDE, (p.v - v) / 2) < REACH) {
      p.taken = t
      won.push(p)
    }
  }
  return { ...course, from, over, long: over + REST, plants, won, who: sideOf(course, count - 1) }
}
/** The first one is only there at the beginning, and the others go round. */
const PLAN: [first: 0 | 1, count: number, picks: [number, number][]][] = [
  [1, 4, [[0, 0.5], [1, 0.72], [2, 0.72]]],
  [1, 6, [[1, 0.5], [2, 0.3], [3, 0.34], [5, 0.6]]],
  [0, 5, [[1, 0.56], [3, 0.64], [4, 0.62]]],
  [1, 7, [[1, 0.62], [3, 0.36], [4, 0.32], [6, 0.54]]],
  [1, 5, [[2, 0.5], [3, 0.3], [4, 0.32]]],
]
const points: (Point & Course)[] = []
/** They are worked out once, when the first picture is drawn. */
function all() {
  if (!points.length) for (const [i, plan] of PLAN.entries()) { const last = points.at(-1); points.push(point(i + 2, last ? last.from + last.long : 0, !i, ...plan)) }
  return points
}

/** A paddle goes back towards the middle after a hit, and to the ball as soon as the other player has hit it. The last ball is too far away for whoever loses the point. */
function stand(p: Point & Course, side: 0 | 1, t: number): number {
  const own = side === p.first ? 0 : 1
  const end = p.hits.length - 1
  const spot = (i: number) => (i < 0 ? 0 : i === end ? p.hits[i] - Math.sign(p.hits[i]) * 0.62 : p.hits[i])
  // The last of its own that it goes for.
  const last = side === p.who ? end - 1 : end
  const n = Math.min(last, Math.max(own - 2, Math.floor((t - when(own)) / BEAT / 2) * 2 + own))
  if (n === last) return lerp(spot(n), 0, ease(clamp((t - when(n)) / REST)))
  const back = lerp(spot(n), spot(n) * 0.3, ease(clamp((t - when(n)) / BEAT)))
  return lerp(back, spot(n + 2), ease(clamp((t - Math.max(0, when(n + 1)) - BEAT * 0.12) / (BEAT * 0.72))))
}

/** Everything at one moment. */
export function rallyAt(time: number) {
  const points = all()
  const [{ long: opening }, last] = [points[0], points.at(-1)!]
  const [slow, round] = [opening / SLOW, last.from + last.long - opening]
  const t = time < slow ? time * SLOW : opening + ((time - slow) % round)
  const at = points.findIndex((p) => t < p.from + p.long)
  const p = points[at]
  const now = t - p.from
  const since = Math.floor((now - SERVE) / BEAT)
  const hit = now >= SERVE && since < p.hits.length - 1 ? { side: sideOf(p, since), ago: now - when(since), v: p.hits[since] } : null
  return {
    now, point: p, hit,
    /** The point before this one, if there is any. */
    before: at === 1 && time - slow >= round ? last : points[at - 1] as Point | undefined,
    flying: now < p.over,
    ball: (t: number) => flight(p, clamp(t, 0, p.over)),
    paddles: [stand(p, 0, now), stand(p, 1, now)] as const,
    /** How big a plant is, from 0 to 1, and then how ripe. */
    grown: (o: Plant) => ease(clamp((now - when(o.from) + 0.3) / (BEAT * 1.1))),
    ripeness: (o: Plant) => ease(clamp((now - o.ripe + BEAT * 0.8) / (BEAT * 0.8))),
    /** When and where each hit is. */
    hits: p.hits.slice(0, -1).map((v, i) => ({ v, at: when(i), side: sideOf(p, i) })),
  }
}

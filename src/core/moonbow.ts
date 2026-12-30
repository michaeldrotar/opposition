import { shoot, TICK, wave, type Ball, type Star } from './sim'

/** A rainbow from one half of the court to the other. Its ends go up and down from where they are at a serve, always on opposite sides, so that each is to one player what the other is to the other: `way` and `side` say to which side, `from` how far along they start, and `now` is in ticks of play. */
export interface Bow { way: 1 | -1; side: 1 | -1; from: number; now: number }
/** A ball on its way along the rainbow. `lane`: from -1, the outermost colour, to 1. `gone` goes from 0 to 1, and stays there once it has left. A new one replaces it, it never changes. */
export interface Ride { lane: number; gone: number }
/** Of a ball that the rainbow doesn’t take. */
export const RODE: Ride = { lane: 0, gone: 1 }
/** How big the ring at each end is, and how far from the centre line. */
export const BOW = 0.1
export const END = 0.46
/** It leaves at least this fast. */
const KICK = 2.2
/** How far the rainbow rises above the line between its ends. */
const RISE = 0.36
/** How much faster a ball goes along it. */
const RIDE = 6

/** Its left and its right end, `ahead` ticks from now. */
export function endsOf({ way, side, from, now }: Bow, ahead = 0): [Star, Star] {
  const y = way * side * 0.34 * wave(from * 2 * Math.PI + (now + ahead) * TICK * 0.5)
  return [{ x: -END, y }, { x: END, y: -y }]
}
/** A place on it for a ball that flies to the side `dir`, from the end behind it at 0 to the one ahead at 1. Counted from there, so that both players of an online match get exactly the same. */
export function along([left, right]: [Star, Star], dir: 1 | -1, k: number): Star {
  const across = wave(Math.PI * (0.5 + k))
  return { x: -dir * END * across, y: (dir > 0 ? left : right).y * across - RISE * wave(Math.PI * k) }
}
export const riding = (b: Ball) => !!b.ride && b.ride.gone < 1

/** Take a ball that is at one of its ends along to the other, once for every shot. So one that gets there past the centre line turns back. `v` is its speed. With `straight`, it leaves straight on, as it looks until its colour shows how it will. True while it rides. */
export function ride(b: Ball, bow: Bow, v: number, ahead: number, straight = false) {
  if (b.ride ? b.ride.gone >= 1 : Math.abs(Math.abs(b.x) - END) > BOW) return false
  const ends = endsOf(bow, ahead)
  if (!b.ride) {
    const end = ends[b.x > 0 ? 1 : 0]
    const [dx, dy] = [b.x - end.x, b.y - end.y]
    if (dx * dx + dy * dy > BOW * BOW) return false
    // By how much it would have missed the middle.
    const off = ((dy * b.dx - dx * b.dy) * b.dir) / Math.sqrt(b.dx * b.dx + b.dy * b.dy)
    b.ride = { lane: straight ? 0 : off / BOW, gone: 0 }
    b.dir = b.x > 0 ? -1 : 1
  }
  const { lane } = b.ride
  const gone = Math.min(1, b.ride.gone + (RIDE * v * TICK) / (4 * END))
  b.ride = { lane, gone }
  Object.assign(b, along(ends, b.dir, gone))
  // It leaves like off a paddle, by where it came in.
  if (gone === 1) { const { dx, dy } = shoot(0, 0, b.dir, lane, 'set', 0); b.dx = dx; b.dy = dy; b.quick = Math.max(b.quick, KICK) }
  return true
}

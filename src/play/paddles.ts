import { starColor } from '../core/rank'
import { colorOf } from '../net/names'

/** Somebody in an online match. They have a `league` if it is ranked and they are placed. */
interface Contender { name: string; league?: string }

/** The colours of both paddles in an online match: a rank's star, or else the player's name. Everybody sees the same, except that a rival without a rank turns white next to the same colour. */
export function paddles(you: Contender, foe: Contender): [you: string, foe: string] {
  const mine = starColor(you.league) ?? colorOf(you.name)
  const theirs = starColor(foe.league) ?? colorOf(foe.name)
  return [mine, theirs === mine && !starColor(foe.league) ? '#ffffff' : theirs]
}

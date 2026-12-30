import { Bot, LEVELS, MINDS } from './bots'
import { Match, ONLINE, RULES, type Input } from './sim'

/** One player’s inputs of a match, a character for each tick, so that a browser can keep them. */
const SPACE = 48
const INPUTS = 4002
export const toMoves = (inputs: Input[]) => {
  let moves = ''
  for (const { to, boost } of inputs) moves += String.fromCharCode((to + 1000) * 2 + Number(boost) + SPACE)
  return moves
}
/** `null` if they are none. */
function fromMoves(moves: string): Input[] | null {
  const all = Array.from({ length: moves.length }, (_, i) => moves.charCodeAt(i) - SPACE)
  return all.every((n) => n >= 0 && n < INPUTS) ? all.map((n) => ({ to: (n >> 1) - 1000, boost: !!(n & 1) })) : null
}

/** The versions of the rules and of the AIs that a match was played with. */
export const VERSION = `${RULES}.${MINDS}`
/** A finished match against the AI of a `level`. When it `began`, in ms, decides about its chances, so that every match is another one. */
export interface Solo { version: string; custom: string; level: number; began: number; moves: string }
/** A finished match against another player, with the host’s moves first. */
export interface Pair { version: string; custom: string; seed: number; moves: string; theirs: string }
export type Played = Solo | Pair

export const seedOf = (began: number) => (began % 2 ** 32) | 0
/** Ticks. An AI takes a while to think all of its moves again, and the database stops after a second. The longest matches against an AI take about 6 minutes, because rallies speed up. */
const SOLO = 60 * 60 * 8
const PAIR = 60 * 60 * 20

/** Play a match again, with the AI’s own moves if it was against one. Says whether the player won, or the host, and `null` if the match didn’t happen like this. */
export function judge(played: Played): boolean | null {
  const solo = 'level' in played
  if (played.version !== VERSION || played.moves.length > (solo ? SOLO : PAIR)) return null
  const mine = fromMoves(played.moves)
  const theirs = solo ? null : fromMoves(played.theirs)
  if (!mine || (solo ? !LEVELS[played.level] || !Number.isSafeInteger(played.began) : theirs?.length !== mine.length)) return null
  const seed = solo ? seedOf(played.began) : played.seed
  const match = new Match(seed, { ...(!solo && ONLINE), custom: played.custom })
  const bot = solo && new Bot(LEVELS[played.level], 1, seed)
  mine.forEach((input, i) => {
    match.step(input, bot ? bot.think(match) : theirs![i])
    match.events.length = 0
  })
  return match.winner === null || match.tick !== mine.length ? null : match.winner === 0
}

import { TICK } from '../core/sim'
import { PAUSES, type Duel } from '../net/duel'

/** What the pause button says. `text` is written on it, and `label` is read out and shown on hover. `blocked`: it does nothing now. */
export interface Pausing { icon: 'pause' | 'play'; text: string; label: string; blocked: boolean }

/**
 * Whether a match can be paused, and if not, why.
 * `duel` is there in an online match, against `foe`. `over`: the last point was just played. `aside`: the menu is open, but the match goes on.
 */
export function pausing({ mode, duel, foe, over, aside }: { mode: 'found' | 'play' | 'pause'; duel?: Pick<Duel, 'holder' | 'pauses' | 'ownFor'> | null; foe?: string; over?: boolean; aside?: boolean }): Pausing {
  const say = (icon: Pausing['icon'], text: string, label: string, blocked = false) => ({ icon, text, label, blocked })
  if (mode === 'found') return say('pause', 'Not started yet', 'You can pause once the match has started', true)
  if (over) return say('pause', 'Match over', 'The match is over', true)
  if (mode === 'pause') {
    const own = duel?.holder === 1 ? Math.ceil(duel.ownFor * TICK) : 0
    return own ? say('play', `Resume in ${own} s`, `${foe} paused the match. You can resume in ${own} s`, true) : say('play', '', aside ? 'Keep playing (Esc)' : 'Resume (Esc)')
  }
  if (!duel) return say('pause', '', 'Pause (Esc)')
  return duel.pauses ? say('pause', `${duel.pauses} left`, `Pause (Esc). ${duel.pauses} of ${PAUSES} left`) : say('pause', 'No pauses left', 'No pauses left. Open the menu while the match goes on (Esc)')
}

import { starColor } from './core/rank'

/** The sign of a rank, always with its name beside it. Players have round dots, and so do the bots, which share the names of these stars. */
export const star = (league: string) => `<svg class="star" viewBox="-12 -12 24 24" aria-hidden="true" style="color:${starColor(league) ?? '#fff'}"><path fill="currentColor" d="M0-12C1.500-3.500 3.500-1.500 12 0C3.500 1.500 1.500 3.500 0 12C-1.500 3.500-3.500 1.500-12 0C-3.500-1.500-1.500-3.500 0-12Z"/></svg>`

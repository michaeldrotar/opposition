/** A drawing that a text or a label explains. */
export const icon = (inside: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`

/** What pausing and playing look like, in the game and on the front page. */
export const PLAY = icon('<path d="M8 5l11 7l-11 7z"/>')
export const PAUSE = icon('<path d="M8 5v14M16 5v14"/>')

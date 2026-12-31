/** How long to wait, in ms, before trying again what has failed that many times before. */
export const waitAfter = (failed: number) => Math.min(5 * 60_000, 5_000 * 2 ** failed)

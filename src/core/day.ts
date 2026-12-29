/** Days since 1970, which change at midnight UTC for everybody at once. */
export const dayOf = (time = Date.now()) => Math.floor(time / 86_400_000)

/** When something ends by this player’s clock, such as `January 4 at 7:00 AM`. Midnight is 11:59 PM of the day before, so that nobody counts on a day that isn’t part of it. */
export function endOf(ends: number, day: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }) {
  const at = new Date(ends)
  if (!at.getHours() && !at.getMinutes()) at.setMinutes(-1)
  return `${at.toLocaleDateString('en-US', day)} at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}

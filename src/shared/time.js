// Dates and times as people read them: local time, 24-hour clock. `time` can be a number or
// the text the server sends.

const clock = (time) => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** "7 Dec 2026" */
export const dateLabel = (time) =>
  new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** "14:05", "Yesterday 23:00", "7 Dec 08:30" or, in another year, "7 Dec 2025 08:30" */
export function whenLabel(time, now) {
  const day = new Date(time).toDateString()
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  if (day === new Date(now).toDateString()) return clock(time)
  if (day === yesterday.toDateString()) return `Yesterday ${clock(time)}`
  const sameYear = new Date(time).getFullYear() === new Date(now).getFullYear()
  const date = sameYear
    ? new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : dateLabel(time)
  return `${date} ${clock(time)}`
}

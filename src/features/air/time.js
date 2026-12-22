// How times are written in the Air cards. No React or network here.

/** "14:05" */
export const formatClock = (time) =>
  new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** "Today", "Yesterday" or "7 Dec" */
export function dayLabel(time, now = Date.now()) {
  const date = new Date(time)
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  if (date.toDateString() === new Date(now).toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** "Today 14:05 – 17:12" */
export const timeRange = (start, end, now) => `${dayLabel(start, now)} ${formatClock(start)} – ${formatClock(end)}`

// Small helpers for notifications, with no React or network in them.
import { formatClock } from './history.js'

const POPUP_MS = 10 * 60 * 1000 // older than this it's only worth listing, not popping up

/** The notification to pop up over the map, or null. `list` is newest first. */
export function popupFor(list, now) {
  return list.find((item) => !item.read && now - Date.parse(item.at) < POPUP_MS) ?? null
}

/** "14:05", "Yesterday 23:00" or "7 Dec 08:30" */
export function whenLabel(time, now) {
  const day = new Date(time).toDateString()
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  if (day === new Date(now).toDateString()) return formatClock(time)
  if (day === yesterday.toDateString()) return `Yesterday ${formatClock(time)}`
  return `${new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${formatClock(time)}`
}

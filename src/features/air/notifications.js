// Small helpers for notifications, with no React or network in them.
import { dayLabel, formatClock } from './time.js'

const POPUP_MS = 10 * 60 * 1000 // older than this it's only worth listing, not popping up

/** The notification to pop up over the map, or null. `list` is newest first. */
export function popupFor(list, now) {
  return list.find((item) => !item.read && now - Date.parse(item.at) < POPUP_MS) ?? null
}

/** "14:05", "Yesterday 23:00" or "7 Dec 08:30" */
export function whenLabel(time, now) {
  const day = dayLabel(time, now)
  return day === 'Today' ? formatClock(time) : `${day} ${formatClock(time)}`
}

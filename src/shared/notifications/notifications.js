// Small helpers for notifications, with no React or network in them.

const POPUP_MS = 10 * 60 * 1000 // older than this it's only worth listing, not popping up

const clock = (time) => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** The notification to pop up over the map, or null. `list` is newest first. */
export function popupFor(list, now) {
  return list.find((item) => !item.read && now - Date.parse(item.at) < POPUP_MS) ?? null
}

/** Whether pressing it opens something: its module, or a page such as /account. */
export const leadsSomewhere = (item) => Boolean(item.module || item.target)

/** "14:05", "Yesterday 23:00" or "7 Dec 08:30" */
export function whenLabel(time, now) {
  const day = new Date(time).toDateString()
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  if (day === new Date(now).toDateString()) return clock(time)
  if (day === yesterday.toDateString()) return `Yesterday ${clock(time)}`
  return `${new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${clock(time)}`
}

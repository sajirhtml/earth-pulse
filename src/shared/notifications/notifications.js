// Small helpers for notifications, with no React or network in them.

const POPUP_MS = 10 * 60 * 1000 // older than this it's only worth listing, not popping up

/** The notification to pop up over the map, or null. `list` is newest first. */
export function popupFor(list, now) {
  return list.find((item) => !item.read && now - Date.parse(item.at) < POPUP_MS) ?? null
}

/** Whether pressing it opens something: its module, or a page such as /account. */
export const leadsSomewhere = (item) => Boolean(item.module || item.target)

// Which page is open, kept in the address bar so refresh, links and the back button work.
// "/" is the map. Anything in pages.js opens over it.
import { useSyncExternalStore } from 'react'

// The browser announces the back and forward buttons with this event.
function subscribe(listener) {
  window.addEventListener('popstate', listener)
  return () => window.removeEventListener('popstate', listener)
}

/** The path that is open now, such as "/account". */
export const usePath = () => useSyncExternalStore(subscribe, () => window.location.pathname)

/** Opens a path without reloading the page, so the globe keeps running. */
export function go(path) {
  if (path === window.location.pathname) return
  window.history.pushState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate')) // pushState doesn't announce itself
}

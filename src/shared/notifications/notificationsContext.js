import { createContext, useContext } from 'react'

export const NotificationsContext = createContext(null)

/**
 * The logged-in user's notifications, from every module. Empty when logged out.
 *   list            the newest 50: { id, module, target, title, body, read, at }
 *   unread          the ids of the ones they haven't seen
 *   markRead(ids)
 *   loaded, error, at (when the list was fetched), loggedIn
 */
export const useNotifications = () => useContext(NotificationsContext)

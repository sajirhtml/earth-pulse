import { createContext, useContext, useEffect, useEffectEvent } from 'react'

export const LiveContext = createContext(null) // the connection itself; see LiveProvider.jsx

/**
 * Runs `handler` when the server says something changed, with sendToUser() or sendToAdmins()
 * in server/src/shared/live.js:
 *   useLive('notifications', loadNotifications)
 * It also runs after every connection, because a message may have been missed before it.
 */
export function useLive(event, handler) {
  const socket = useContext(LiveContext)
  const onChange = useEffectEvent(handler) // always the latest version of it

  useEffect(() => {
    const run = () => onChange()
    socket.on(event, run)
    socket.on('connect', run)
    return () => {
      socket.off(event, run)
      socket.off('connect', run)
    }
  }, [socket, event])
}

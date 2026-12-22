import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '../auth/authContext'
import { LiveContext } from './liveContext'

/** Keeps a connection to the server open while someone is logged in. Use it with useLive(). */
export default function LiveProvider({ children }) {
  const { user, refresh } = useAuth()
  const userId = user?.id ?? null
  const [socket] = useState(() => io({ path: '/api/socket.io', autoConnect: false }))

  useEffect(() => {
    if (userId == null) return
    // The server closes the connection itself when something about this account has changed
    // (recheckUser), so ask who we are now. We also have to connect again ourselves then;
    // after any other reason Socket.IO does that.
    const onDisconnect = (reason) => {
      if (reason !== 'io server disconnect') return
      refresh()
      socket.connect()
    }
    socket.on('disconnect', onDisconnect)
    // Our role or login may also have changed while we weren't connected.
    socket.on('connect', refresh)
    socket.connect()
    return () => {
      socket.off('disconnect', onDisconnect)
      socket.off('connect', refresh)
      socket.disconnect()
    }
  }, [userId, socket, refresh])

  return <LiveContext.Provider value={socket}>{children}</LiveContext.Provider>
}

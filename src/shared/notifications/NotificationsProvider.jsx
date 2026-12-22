import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/authContext'
import { useLive } from '../live/liveContext'
import { fetchNotifications, markNotificationsRead } from './notificationsApi'
import { NotificationsContext } from './notificationsContext'

const POLL_MS = 30000 // the server tells us about new ones; this is for when that doesn't get through
const NOTHING = []

/** Loads the logged-in user's notifications and keeps them up to date. */
export default function NotificationsProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  // `at` is when the list was fetched. Remembering whose it is hides it at once on log out.
  const [feed, setFeed] = useState({ userId: null, list: NOTHING, at: 0, error: '' })
  // Marked read here, but maybe not yet in the latest answer from the server.
  const [readHere, setReadHere] = useState(() => new Set())
  const loaded = userId != null && feed.userId === userId
  const lastRequest = useRef(0)

  const load = useCallback(async () => {
    if (userId == null) return
    const request = ++lastRequest.current
    let list = null
    let error = ''
    try {
      list = await fetchNotifications()
    } catch (problem) {
      error = problem.message
    }
    if (request !== lastRequest.current) return // a newer request is on its way
    setFeed((previous) => ({
      userId,
      list: list ?? (previous.userId === userId ? previous.list : NOTHING),
      at: Date.now(),
      error,
    }))
  }, [userId])

  useLive('notifications', load)

  // Keeps checking while the tab is in the background, so the news is there when you return.
  useEffect(() => {
    load()
    const timer = setInterval(load, POLL_MS)
    return () => clearInterval(timer)
  }, [load])

  const markRead = useCallback((ids) => {
    if (!ids.length) return
    setReadHere((current) => new Set([...current, ...ids]))
    // If this fails, they simply show as unread again after a reload.
    markNotificationsRead(ids).catch(() => {})
  }, [])

  const value = useMemo(() => {
    const list = loaded
      ? feed.list.map((item) => (readHere.has(item.id) ? { ...item, read: true } : item))
      : NOTHING
    return {
      loggedIn: userId != null,
      loaded,
      error: loaded ? feed.error : '',
      list,
      unread: list.filter((item) => !item.read).map((item) => item.id),
      at: feed.at,
      markRead,
    }
  }, [userId, loaded, feed, readHere, markRead])

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

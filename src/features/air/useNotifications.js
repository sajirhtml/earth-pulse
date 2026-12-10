import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../shared/auth/authContext'
import { fetchNotifications, markNotificationsRead } from './notificationsApi'

const POLL_MS = 30000
const NOTHING = []

/** The logged-in user's notifications, checked every 30 seconds. Empty when logged out. */
export default function useNotifications() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  // `at` is when the list was fetched. Remembering whose it is hides it at once on log out.
  const [feed, setFeed] = useState({ userId: null, list: NOTHING, at: 0, error: '' })
  // Marked read here, but maybe not yet in the latest answer from the server.
  const [readHere, setReadHere] = useState(() => new Set())
  const loaded = userId != null && feed.userId === userId

  // Keeps checking while the tab is in the background, so the news is there when you return.
  useEffect(() => {
    if (userId == null) return
    let active = true
    let timer = null
    async function poll() {
      try {
        const list = await fetchNotifications()
        if (active) setFeed({ userId, list, at: Date.now(), error: '' })
      } catch (error) {
        if (active) {
          setFeed((previous) => ({
            userId,
            list: previous.userId === userId ? previous.list : NOTHING,
            at: Date.now(),
            error: error.message,
          }))
        }
      }
      if (active) timer = setTimeout(poll, POLL_MS)
    }
    poll()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [userId])

  const list = useMemo(
    () => (loaded ? feed.list.map((item) => (readHere.has(item.id) ? { ...item, read: true } : item)) : NOTHING),
    [loaded, feed.list, readHere],
  )

  return {
    loggedIn: userId != null,
    loaded,
    error: loaded ? feed.error : '',
    list,
    at: feed.at,
    markRead: (ids) => {
      setReadHere((current) => new Set([...current, ...ids]))
      // If this fails, they simply show as unread again after a reload.
      markNotificationsRead(ids).catch(() => {})
    },
  }
}

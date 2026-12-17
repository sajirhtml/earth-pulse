import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../shared/auth/authContext'
import { clearSearches, fetchSearches, saveSearch } from './searchesApi'
import { addRecent } from './search'

const RECENT_KEY = 'earth-pulse:air-recent'

function loadLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY))
    if (Array.isArray(saved)) return saved
  } catch {
    // ignore unreadable saved state
  }
  return []
}

/**
 * The flights the user picked from the search box, newest first.
 * Logged in: kept in the database, so they follow the account. Logged out: kept in this browser.
 * Returns { recent, add(item), clear() }.
 */
export function useRecentSearches() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [local, setLocal] = useState(loadLocal)
  const [saved, setSaved] = useState([])

  useEffect(() => {
    if (!userId) return
    let ignore = false
    fetchSearches()
      .then((searches) => !ignore && setSaved(searches))
      .catch(() => {}) // the list just stays empty
    return () => {
      ignore = true
    }
  }, [userId])

  const add = useCallback(
    (item) => {
      if (userId) {
        setSaved((previous) => addRecent(previous, item))
        saveSearch(item).catch(() => {}) // the list on screen is already right; it is only a convenience
      } else {
        setLocal((previous) => {
          const next = addRecent(previous, item)
          localStorage.setItem(RECENT_KEY, JSON.stringify(next))
          return next
        })
      }
    },
    [userId],
  )

  const clear = useCallback(() => {
    if (userId) {
      setSaved([])
      clearSearches().catch(() => {})
    } else {
      setLocal([])
      localStorage.removeItem(RECENT_KEY)
    }
  }, [userId])

  return { recent: userId ? saved : local, add, clear }
}

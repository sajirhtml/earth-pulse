import { useEffect, useState } from 'react'
import { useAuth } from '../../shared/auth/authContext'
import { knownCallsign } from './aircraft'
import { clearSearches, fetchSearches, saveSearch } from './searchesApi'
import { addRecent } from './search'

const RECENT_KEY = 'earth-pulse:air-recent'
const NOTHING = []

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
  // Remembering whose list this is means a different log in never sees the previous one's.
  const [saved, setSaved] = useState({ userId: null, searches: NOTHING })

  useEffect(() => {
    if (!userId) return
    let ignore = false
    fetchSearches()
      .then((searches) => !ignore && setSaved({ userId, searches }))
      .catch(() => {}) // the list just stays empty
    return () => {
      ignore = true
    }
  }, [userId])

  const savedHere = saved.userId === userId ? saved.searches : NOTHING

  const add = (aircraft) => {
    const item = { ...aircraft, callsign: knownCallsign(aircraft) }
    if (userId) {
      setSaved({ userId, searches: addRecent(savedHere, item) })
      saveSearch(item).catch(() => {}) // the list on screen is already right; it is only a convenience
    } else {
      const next = addRecent(local, item)
      setLocal(next)
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    }
  }

  const clear = () => {
    if (userId) {
      setSaved({ userId, searches: NOTHING })
      clearSearches().catch(() => {})
    } else {
      setLocal(NOTHING)
      localStorage.removeItem(RECENT_KEY)
    }
  }

  return { recent: userId ? savedHere : local, add, clear }
}

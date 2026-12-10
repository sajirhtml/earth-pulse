import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../shared/auth/authContext'
import { fetchWatchedAircraft } from './aircraft'
import { createEntry, fetchEntries, removeEntry, saveEntry } from './watchlistApi'

const LIVE_MS = 30000
const NOTHING = []
const NO_LIVE = { key: '', aircraft: NOTHING, failed: false }

/**
 * The logged-in user's watchlist and where those aircraft are now.
 * Everything is empty when logged out.
 */
export default function useWatchlist() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  // Remembering whose list this is means a log out or a different log in hides it at once.
  const [list, setList] = useState({ userId: null, entries: NOTHING, error: '' })
  const [live, setLive] = useState(NO_LIVE)

  const loaded = userId != null && list.userId === userId
  const entries = loaded ? list.entries : NOTHING

  useEffect(() => {
    if (userId == null) return
    let active = true
    fetchEntries()
      .then((found) => active && setList({ userId, entries: found, error: '' }))
      .catch((error) => active && setList({ userId, entries: NOTHING, error: error.message }))
    return () => {
      active = false
    }
  }, [userId])

  // Which aircraft to ask about. Editing a nickname doesn't change it, so doesn't refetch.
  const key = entries.map((entry) => entry.icao24).sort().join(',')

  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    let timer = null

    async function poll() {
      if (!document.hidden) {
        try {
          const { aircraft } = await fetchWatchedAircraft(controller.signal)
          setLive({ key, aircraft, failed: false })
        } catch {
          if (controller.signal.aborted) return
          setLive((previous) => ({ ...previous, key, failed: true }))
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, LIVE_MS)
    }

    poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [key])

  // Only aircraft still on the list, so a deleted one loses its highlight straight away.
  const aircraft = useMemo(() => {
    const saved = new Set(key.split(','))
    return live.aircraft.filter((item) => saved.has(item.icao24))
  }, [live.aircraft, key])

  const watchedIds = useMemo(() => new Set(entries.map((entry) => entry.icao24)), [entries])

  const change = (update) => setList((current) => ({ ...current, entries: update(current.entries) }))

  return {
    loggedIn: userId != null,
    loaded,
    error: loaded ? list.error : '',
    entries,
    watchedIds,
    aircraft,
    // A failed request isn't an answer: it mustn't make aircraft look like they've gone quiet.
    checked: key !== '' && live.key === key && !live.failed,
    liveFailed: key !== '' && live.key === key && live.failed,
    add: async (fields) => {
      const entry = await createEntry(fields)
      change((current) => [entry, ...current])
    },
    update: async (id, fields) => {
      const entry = await saveEntry(id, fields)
      change((current) => current.map((item) => (item.id === id ? entry : item)))
    },
    remove: async (id) => {
      await removeEntry(id)
      change((current) => current.filter((item) => item.id !== id))
    },
  }
}

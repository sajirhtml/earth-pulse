// Fetches road traffic segments, active incidents, and cleared accident history from the
// internal Land API (backed by XAMPP/MySQL), refreshing every 30 seconds while Land is active.
import { useCallback, useEffect, useState } from 'react'
import { call } from './api'

const REFRESH_MS = 30000

export default function useTraffic() {
  const [state, setState] = useState({
    segments: [],
    incidents: [],
    history: [],
    loading: true,
    error: '',
    feedState: 'loading',
    message: '',
    updatedAt: null,
  })

  const refresh = useCallback(async (signal) => {
    const [trafficData, incidentsData, historyData] = await Promise.all([
      fetch('/api/land/traffic', { signal }).then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Could not load road traffic')
        return data
      }),
      fetch('/api/land/incidents', { signal }).then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Could not load traffic incidents')
        return data
      }),
      fetch('/api/land/incidents/history', { signal }).then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Could not load accident history')
        return data
      }),
    ])
    return {
      segments: trafficData.features ?? [],
      incidents: incidentsData.incidents ?? [],
      history: historyData.incidents ?? [],
      feedState: trafficData.state ?? 'live',
      message: trafficData.message ?? '',
      updatedAt: trafficData.updatedAt ? new Date(trafficData.updatedAt) : new Date(),
    }
  }, [])

  useEffect(() => {
    let active = true
    let controller = null
    let timer = null

    const load = () => {
      if (document.hidden) {
        timer = window.setTimeout(load, REFRESH_MS)
        return
      }
      controller = new AbortController()
      refresh(controller.signal)
        .then((next) => {
          if (!active) return
          setState({ ...next, loading: false, error: '' })
        })
        .catch((error) => {
          if (!active || error.name === 'AbortError') return
          setState((current) => ({
            ...current,
            loading: false,
            error: error.message || 'Road traffic feed unavailable.',
          }))
        })
        .finally(() => {
          if (active) timer = window.setTimeout(load, REFRESH_MS)
        })
    }

    load()
    const onVisibility = () => {
      if (!document.hidden) {
        window.clearTimeout(timer)
        controller?.abort()
        load()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      window.clearTimeout(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  const reloadNow = useCallback(async () => {
    const next = await refresh()
    setState({ ...next, loading: false, error: '' })
  }, [refresh])

  const reportIncident = useCallback(
    async (payload) => {
      const data = await call('POST', '/api/land/incidents', payload)
      await reloadNow()
      return data.incident
    },
    [reloadNow],
  )

  const removeIncident = useCallback(
    async (id) => {
      await call('DELETE', `/api/land/incidents/${encodeURIComponent(id)}`)
      await reloadNow()
    },
    [reloadNow],
  )

  return {
    ...state,
    reportIncident,
    removeIncident,
  }
}

// Fetches road traffic segments, active incidents, and cleared accident history from the
// internal Land API (backed by XAMPP/MySQL), refreshing every 30 seconds while Land is active.
import { useCallback, useEffect, useState } from 'react'
import { call } from './api'

const REFRESH_MS = 30000

export default function useTraffic(location) {
  const latitude = Array.isArray(location) ? location[1] : null
  const longitude = Array.isArray(location) ? location[0] : null
  const [state, setState] = useState({
    segments: [],
    incidents: [],
    history: [],
    loading: true,
    error: '',
    message: '',
    feedState: 'loading',
    live: false,
    updatedAt: null,
  })

  const refresh = useCallback(async (signal, lat, lon) => {
    const query = lat == null || lon == null ? '' : `?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
    const [trafficData, incidentsData, historyData] = await Promise.all([
      fetch(`/api/land/traffic${query}`, { signal }).then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Could not load road traffic')
        return data
      }),
      fetch(`/api/land/incidents${query}`, { signal }).then(async (res) => {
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
      feedState: trafficData.state === 'error' || incidentsData.state === 'error'
        ? 'error'
        : trafficData.state === 'live' && incidentsData.state === 'live'
          ? 'live'
          : trafficData.state === 'idle' || incidentsData.state === 'idle'
            ? 'idle'
            : 'demo',
      live: trafficData.state === 'live' && incidentsData.state === 'live',
      message: trafficData.message || incidentsData.message || '',
      updatedAt: trafficData.updatedAt ? new Date(trafficData.updatedAt) : null,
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
      refresh(controller.signal, latitude, longitude)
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
  }, [refresh, latitude, longitude])

  const reloadNow = useCallback(async () => {
    const next = await refresh(undefined, latitude, longitude)
    setState({ ...next, loading: false, error: '' })
  }, [refresh, latitude, longitude])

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

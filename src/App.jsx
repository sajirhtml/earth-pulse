import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import GlobeMap from './components/GlobeMap'
import TelemetryHud from './components/TelemetryHud'
import AlertCard from './components/AlertCard'
import GaugeCard from './components/GaugeCard'
import AircraftDetails from './components/AircraftDetails'
import { DEMO_AIRCRAFT, deriveAlert, fetchAircraft, nearestAircraft } from './lib/aircraft'
import './App.css'

function formatUtc(date) {
  return `${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`
}

function App() {
  const requestController = useRef(null)
  const globeRef = useRef(null)
  const [aircraft, setAircraft] = useState(DEMO_AIRCRAFT)
  const [selectedId, setSelectedId] = useState(DEMO_AIRCRAFT[0].icao24)
  const [status, setStatus] = useState('demo')
  const [lastUpdated, setLastUpdated] = useState(new Date())
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const refreshAircraft = useCallback(async (bounds, center = bounds.getCenter()) => {
    requestController.current?.abort()
    const controller = new AbortController()
    requestController.current = controller
    setIsLoading(true)
    setError('')
    try {
      const liveAircraft = await fetchAircraft(bounds, controller.signal)
      setAircraft(liveAircraft)
      setSelectedId((current) =>
        liveAircraft.some((item) => item.icao24 === current)
          ? current
          : nearestAircraft(liveAircraft, [center.lng, center.lat])?.icao24,
      )
      setStatus('live')
      setLastUpdated(new Date())
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setStatus('demo')
        setError('Live feed unavailable, showing demo traffic')
      }
    } finally {
      if (requestController.current === controller) setIsLoading(false)
    }
  }, [])

  useEffect(() => () => requestController.current?.abort(), [])

  const selectedAircraft = useMemo(
    () => aircraft.find((item) => item.icao24 === selectedId) ?? null,
    [aircraft, selectedId],
  )

  const alert = useMemo(() => deriveAlert(aircraft, selectedAircraft), [aircraft, selectedAircraft])

  const showOnGlobe = useCallback((target) => {
    setSelectedId(target.icao24)
    globeRef.current?.flyTo(target)
  }, [])

  return (
    <main className="app-shell">
      <GlobeMap
        ref={globeRef}
        aircraft={aircraft}
        selected={selectedAircraft}
        onSelect={setSelectedId}
        onBoundsChange={refreshAircraft}
      />

      <header className="topbar">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="13" />
            <ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(-24 16 16)" />
            <circle cx="16" cy="16" r="2.5" className="brand-core" />
          </svg>
          <h1>Earth Pulse <span>Live air traffic</span></h1>
        </div>
        <div className="feed-status">
          {error && <span className="feed-warning" role="status">{error}</span>}
          <span className={`feed-pill ${status === 'live' ? 'is-live' : ''}`}>
            <span className="status-dot" />
            {isLoading ? 'Refreshing' : status === 'live' ? 'Live' : 'Demo'}
            <span className="feed-time">{formatUtc(lastUpdated)}</span>
          </span>
        </div>
      </header>

      <TelemetryHud aircraft={selectedAircraft} />

      <aside className="side-panel" aria-label="Flight status">
        <AlertCard alert={alert} count={aircraft.length} onShow={showOnGlobe} />
        <GaugeCard aircraft={aircraft} />
        <AircraftDetails aircraft={selectedAircraft} />
      </aside>
    </main>
  )
}

export default App

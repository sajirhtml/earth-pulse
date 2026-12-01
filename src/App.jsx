import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './App.css'

const INITIAL_VIEW = [23.8103, 90.4125]
const DEFAULT_ZOOM = 5

const DEMO_AIRCRAFT = [
  {
    icao24: 'a1b2c3',
    callsign: 'Biman 412',
    originCountry: 'Bangladesh',
    longitude: 90.4125,
    latitude: 23.8103,
    altitude: 10900,
    speed: 218,
    heading: 42,
    squawk: '4521',
  },
  {
    icao24: 'c4d5e6',
    callsign: 'UAE 186',
    originCountry: 'United Arab Emirates',
    longitude: 88.3639,
    latitude: 22.5726,
    altitude: 7200,
    speed: 184,
    heading: 125,
    squawk: '2234',
  },
  {
    icao24: 'f7a8b9',
    callsign: 'Qatar 638',
    originCountry: 'Qatar',
    longitude: 91.7832,
    latitude: 24.8949,
    altitude: 3100,
    speed: 112,
    heading: 284,
    squawk: '6102',
  },
  {
    icao24: 'd0e1f2',
    callsign: 'Thai 322',
    originCountry: 'Thailand',
    longitude: 92.9376,
    latitude: 19.076,
    altitude: 11800,
    speed: 235,
    heading: 198,
    squawk: '7015',
  },
]

function altitudeBand(altitude) {
  if (altitude < 3000) return { label: 'Low altitude', color: '#f59e0b' }
  if (altitude < 9000) return { label: 'Mid altitude', color: '#38bdf8' }
  return { label: 'High altitude', color: '#a78bfa' }
}

function formatAltitude(altitude) {
  return altitude == null ? '—' : `${Math.round(altitude).toLocaleString()} m`
}

function formatSpeed(speed) {
  return speed == null ? '—' : `${Math.round(speed * 3.6)} km/h`
}

function toAircraft(state) {
  const [
    icao24,
    rawCallsign,
    originCountry,
    ,
    ,
    longitude,
    latitude,
    baroAltitude,
    onGround,
    velocity,
    heading,
    ,
    ,
    ,
    geoAltitude,
    squawk,
  ] = state

  if (longitude == null || latitude == null) return null

  return {
    icao24: icao24?.toUpperCase() ?? 'UNKNOWN',
    callsign: rawCallsign?.trim() || 'Unknown callsign',
    originCountry: originCountry || 'Unknown origin',
    longitude,
    latitude,
    altitude: geoAltitude ?? baroAltitude,
    speed: velocity,
    heading: heading ?? 0,
    squawk: squawk || '—',
    onGround: Boolean(onGround),
  }
}

async function fetchAircraft(bounds, signal) {
  const params = new URLSearchParams({
    lamin: bounds.getSouth().toFixed(3),
    lomin: bounds.getWest().toFixed(3),
    lamax: bounds.getNorth().toFixed(3),
    lomax: bounds.getEast().toFixed(3),
  })
  const response = await fetch(`/api/aircraft?${params}`, {
    signal,
  })
  if (!response.ok) throw new Error(`Aircraft feed returned ${response.status}`)
  const payload = await response.json()
  return (payload.states ?? []).map(toAircraft).filter(Boolean)
}

function AircraftIcon({ heading, color, selected }) {
  return L.divIcon({
    className: 'aircraft-icon-wrapper',
    html: `<span class="aircraft-icon ${selected ? 'is-selected' : ''}" style="--aircraft-color:${color};--aircraft-heading:${heading}deg"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 13.2 14 10.1V4.4c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6v5.7l-7.5 3.1v1.8l7.5-1.2v4.1l-2.1 1.4v1.3l3.7-.7 3.7.7v-1.3L14 17.9v-4.1l7.5 1.2v-1.8Z"/></svg></span>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  })
}

function ViewportWatcher({ onBoundsChange }) {
  const map = useMap()
  useEffect(() => {
    let timer
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => onBoundsChange(map.getBounds()), 350)
    }

    map.on('moveend', refresh)
    map.on('zoomend', refresh)
    refresh()
    return () => {
      window.clearTimeout(timer)
      map.off('moveend', refresh)
      map.off('zoomend', refresh)
    }
  }, [map, onBoundsChange])
  return null
}

function MapResizeHandler() {
  const map = useMap()
  useEffect(() => {
    const timer = window.setTimeout(() => map.invalidateSize(), 100)
    return () => window.clearTimeout(timer)
  }, [map])
  return null
}

function App() {
  const requestController = useRef(null)
  const [aircraft, setAircraft] = useState(DEMO_AIRCRAFT)
  const [selectedId, setSelectedId] = useState(DEMO_AIRCRAFT[0].icao24)
  const [status, setStatus] = useState('demo')
  const [lastUpdated, setLastUpdated] = useState(new Date())
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const refreshAircraft = useCallback(async (bounds) => {
    requestController.current?.abort()
    const controller = new AbortController()
    requestController.current = controller
    setIsLoading(true)
    setError('')
    try {
      const liveAircraft = await fetchAircraft(bounds, controller.signal)
      setAircraft(liveAircraft)
      setSelectedId((current) =>
        liveAircraft.some((item) => item.icao24 === current) ? current : liveAircraft[0]?.icao24,
      )
      setStatus('live')
      setLastUpdated(new Date())
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setStatus('demo')
        setError('Live feed unavailable. Showing demonstration traffic.')
      }
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => () => requestController.current?.abort(), [])

  const selectedAircraft = useMemo(
    () => aircraft.find((item) => item.icao24 === selectedId) ?? null,
    [aircraft, selectedId],
  )

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">◎</span>
          <div>
            <p className="eyebrow">EARTH PULSE</p>
            <h1>Live air traffic</h1>
          </div>
        </div>
        <div className="feed-status">
          <span className={`status-dot ${status === 'live' ? 'is-live' : ''}`} />
          {status === 'live' ? 'Live feed' : 'Preview feed'}
          <span className="updated-time">Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </header>

      <section className="workspace">
        <div className="map-panel">
          <div className="map-heading">
            <div>
              <p className="eyebrow">AIR LAYER / GLOBAL VIEW</p>
              <h2>Aircraft positions</h2>
            </div>
            <div className="map-meta">
              <span>{aircraft.length} aircraft visible</span>
              <span className="refresh-pill">{isLoading ? 'Refreshing…' : 'Auto-refresh on map move'}</span>
            </div>
          </div>
          <div className="map-frame">
            <MapContainer center={INITIAL_VIEW} zoom={DEFAULT_ZOOM} minZoom={2} className="traffic-map" zoomControl={false}>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapResizeHandler />
              <ViewportWatcher onBoundsChange={refreshAircraft} />
              {aircraft.map((item) => {
                const band = altitudeBand(item.altitude)
                return (
                  <Marker
                    key={item.icao24}
                    position={[item.latitude, item.longitude]}
                    icon={AircraftIcon({ heading: item.heading, color: band.color, selected: item.icao24 === selectedId })}
                    eventHandlers={{ click: () => setSelectedId(item.icao24) }}
                  >
                    <Popup>
                      <strong>{item.callsign}</strong>
                      <br />
                      {formatAltitude(item.altitude)} · {formatSpeed(item.speed)}
                    </Popup>
                  </Marker>
                )
              })}
            </MapContainer>
            <div className="map-legend">
              <span className="legend-title">Altitude</span>
              <span><i className="legend-dot low" />Under 3 km</span>
              <span><i className="legend-dot mid" />3–9 km</span>
              <span><i className="legend-dot high" />Over 9 km</span>
            </div>
            {error && <div className="map-notice" role="status">{error}</div>}
          </div>
        </div>

        <aside className="detail-panel">
          <div className="panel-title">
            <div>
              <p className="eyebrow">SELECTED AIRCRAFT</p>
              <h2>{selectedAircraft?.callsign ?? 'No aircraft selected'}</h2>
            </div>
            <span className="live-badge"><span />LIVE</span>
          </div>
          {selectedAircraft ? (
            <>
              <div className="aircraft-summary">
                <div className="large-plane" style={{ '--plane-rotation': `${selectedAircraft.heading}deg` }}>✈</div>
                <div>
                  <strong>{selectedAircraft.originCountry}</strong>
                  <span>{altitudeBand(selectedAircraft.altitude).label}</span>
                </div>
              </div>
              <dl className="data-grid">
                <div><dt>ICAO address</dt><dd>{selectedAircraft.icao24}</dd></div>
                <div><dt>Altitude</dt><dd>{formatAltitude(selectedAircraft.altitude)}</dd></div>
                <div><dt>Ground speed</dt><dd>{formatSpeed(selectedAircraft.speed)}</dd></div>
                <div><dt>Heading</dt><dd>{selectedAircraft.heading == null ? '—' : `${Math.round(selectedAircraft.heading)}°`}</dd></div>
                <div><dt>Squawk code</dt><dd>{selectedAircraft.squawk}</dd></div>
                <div><dt>Status</dt><dd>{selectedAircraft.onGround ? 'On ground' : 'Airborne'}</dd></div>
              </dl>
              <div className="selection-help">Select another aircraft on the map to inspect its live telemetry.</div>
            </>
          ) : (
            <div className="empty-selection">Click an aircraft marker to see its telemetry.</div>
          )}
        </aside>
      </section>
    </main>
  )
}

export default App

import { useEffect, useMemo, useState } from 'react'
import { prefersReducedMotion, useMap } from '../../../shared/map/mapContext'
import { useGeoJsonSource, useMapLayer, EMPTY_COLLECTION } from '../../../shared/map/mapHooks'
import { formatAltitude, formatSpeed } from '../aircraft'
import { boundsOf, flightLabel, positionAt, splitFlights } from '../history'
import { formatClock } from '../time'
import { entryTitle } from '../watchlist'
import { fetchHistory } from '../watchlistApi'

const PLAY_SECONDS = 20 // a whole flight plays in this long, however long it took
const TICK_MS = 100

// The whole flight faintly, the part already replayed brightly, and a plane at that moment.
const WHOLE_LAYER = {
  id: 'air-replay-whole',
  type: 'line',
  source: 'air-replay',
  filter: ['==', ['get', 'part'], 'whole'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 2.5, 'line-opacity': 0.4 },
}
const DONE_LAYER = {
  id: 'air-replay-done',
  type: 'line',
  source: 'air-replay',
  filter: ['==', ['get', 'part'], 'done'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 3.5 },
}
const RING_LAYER = {
  id: 'air-replay-ring',
  type: 'circle',
  source: 'air-replay',
  filter: ['==', ['get', 'part'], 'plane'],
  paint: { 'circle-radius': 17, 'circle-color': '#0b1112', 'circle-stroke-color': '#6fc2c9', 'circle-stroke-width': 2 },
}
const PLANE_LAYER = {
  id: 'air-replay-plane',
  type: 'symbol',
  source: 'air-replay',
  filter: ['==', ['get', 'part'], 'plane'],
  layout: {
    'icon-image': 'air-plane',
    'icon-rotate': ['get', 'heading'],
    'icon-rotation-alignment': 'map',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  },
  paint: { 'icon-color': '#ffffff' },
}

function feature(type, coordinates, properties) {
  return { type: 'Feature', geometry: { type, coordinates }, properties }
}

function drawing(flight, position) {
  if (!flight) return EMPTY_COLLECTION
  const lngLat = (point) => [point.longitude, point.latitude]
  const flown = [...flight.filter((point) => point.at < position.at), position]
  const features = [feature('LineString', flight.map(lngLat), { part: 'whole' })]
  if (flown.length > 1) features.push(feature('LineString', flown.map(lngLat), { part: 'done' }))
  features.push(feature('Point', lngLat(position), { part: 'plane', heading: position.heading ?? 0 }))
  return { type: 'FeatureCollection', features }
}

/** Replays where a saved aircraft has been: draws it on the globe and returns the controls card. */
export default function FlightReplay({ entry, onClose }) {
  const map = useMap()
  const [history, setHistory] = useState({ loading: true, flights: [], error: '' })
  const [chosen, setChosen] = useState(0)
  const [time, setTime] = useState(null) // null = the start of the flight
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    let active = true
    fetchHistory(entry.id)
      .then((points) => active && setHistory({ loading: false, flights: splitFlights(points), error: '' }))
      .catch((error) => active && setHistory({ loading: false, flights: [], error: error.message }))
    return () => {
      active = false
    }
  }, [entry.id])

  const flight = history.flights[chosen]
  const start = flight?.[0].at
  const end = flight?.at(-1).at
  const now = time ?? start
  const position = useMemo(() => (flight ? positionAt(flight, now) : null), [flight, now])
  if (playing && now >= end) setPlaying(false)

  useEffect(() => {
    if (!playing) return
    const step = (end - start) / ((PLAY_SECONDS * 1000) / TICK_MS)
    const timer = setInterval(() => setTime((current) => Math.min(end, (current ?? start) + step)), TICK_MS)
    return () => clearInterval(timer)
  }, [playing, start, end])

  // Frame the whole flight.
  useEffect(() => {
    if (!flight) return
    map.fitBounds(boundsOf(flight), { padding: 60, maxZoom: 9, duration: prefersReducedMotion() ? 0 : 1200 })
  }, [map, flight])

  const data = useMemo(() => drawing(flight, position), [flight, position])
  useGeoJsonSource('air-replay', data)
  useMapLayer(WHOLE_LAYER)
  useMapLayer(DONE_LAYER)
  useMapLayer(RING_LAYER)
  useMapLayer(PLANE_LAYER)

  const togglePlay = () => {
    if (!playing && now >= end) setTime(start)
    setPlaying(!playing)
  }

  return (
    <article className="card">
      <header className="details-header">
        <div>
          <h2 className="details-title">{entryTitle(entry)}</h2>
          <p className="details-subtitle">Where it has been in the last 7 days</p>
        </div>
        <button type="button" className="watch-action" onClick={onClose}>Close</button>
      </header>

      {history.loading && <p className="card-note">Loading history…</p>}
      {history.error && <p className="card-note watch-error" role="alert">{history.error}</p>}
      {!history.loading && !history.error && !flight && (
        <p className="card-note">
          Nothing to replay yet. Saved aircraft have their position recorded once a minute while they are
          broadcasting and the server is running. Check back in a few minutes.
        </p>
      )}

      {flight && (
        <>
          <label className="replay-flight">
            Flight
            <select
              value={chosen}
              onChange={(event) => {
                setChosen(Number(event.target.value))
                setTime(null)
                setPlaying(false)
              }}
            >
              {history.flights.map((item, index) => (
                <option key={item[0].at} value={index}>{flightLabel(item)}</option>
              ))}
            </select>
          </label>
          <div className="replay-controls">
            <button type="button" className="ghost-button" onClick={togglePlay}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <input
              type="range"
              aria-label="Time in the flight"
              aria-valuetext={formatClock(now)}
              min={start}
              max={end}
              step="any"
              value={now}
              onChange={(event) => {
                setPlaying(false)
                setTime(Number(event.target.value))
              }}
            />
          </div>
          <dl className="data-grid">
            <div><dt>Time</dt><dd>{formatClock(now)}</dd></div>
            <div><dt>Altitude</dt><dd>{position.onGround ? 'On ground' : formatAltitude(position.altitude)}</dd></div>
            <div><dt>Speed</dt><dd>{formatSpeed(position.speed)}</dd></div>
            <div><dt>Positions recorded</dt><dd>{flight.length}</dd></div>
          </dl>
        </>
      )}
    </article>
  )
}

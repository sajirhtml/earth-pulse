import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flyTo, useMap, useViewport } from '../../shared/map/mapContext'
import { EMPTY_COLLECTION, sdfIcon, useGeoJsonSource, useMapClick, useMapImage, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import { useOpenRequest, useReportStatus, useSelection } from '../../shared/layers/layerContext'
import { useAuth } from '../../shared/auth/authContext'
import { viewBox } from './area'
import WaterZones from './WaterZones'
import WaterWatchlist from './WaterWatchlist'
import './water.css'

const REFRESH_MS = 15000
const DETAILS_REFRESH_MS = 15000
const FOLLOW_POSITION_REFRESH_MS = 5000
const AREA_DEBOUNCE_MS = 450
const ERROR_AFTER_FAILURES = 2
const SHIP_PATH = 'M12 2 20 10h-3l1 7 3 3H3l3-3 1-7H4l8-8Zm-2 10-1 5h6l-1-5h-4Z'

const VESSEL_LAYER = {
  id: 'water-vessels-icons',
  type: 'symbol',
  source: 'water-vessels',
  layout: {
    'icon-image': 'water-ship',
    'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.42, 6, 0.72, 10, 0.95],
    'icon-rotate': ['coalesce', ['get', 'cog'], ['get', 'heading'], 0],
    'icon-rotation-alignment': 'map',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'symbol-sort-key': ['case', ['get', 'selected'], 1, 0],
  },
  paint: {
    'icon-color': ['case', ['get', 'selected'], '#ffffff', ['get', 'color']],
    'icon-halo-color': 'rgba(0, 0, 0, 0.65)',
    'icon-halo-width': 1.2,
  },
}

const SELECTED_LAYER = {
  id: 'water-vessels-selected',
  type: 'circle',
  source: 'water-vessels',
  filter: ['==', ['get', 'selected'], true],
  paint: {
    'circle-radius': 16,
    'circle-color': 'rgba(111, 194, 201, 0.12)',
    'circle-stroke-color': '#6fc2c9',
    'circle-stroke-width': 1,
    'circle-stroke-opacity': 0.75,
  },
}

const TRACK_LAYER = {
  id: 'water-vessel-trail-line',
  type: 'line',
  source: 'water-vessel-trail',
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#fbbf24', 'line-width': 4, 'line-opacity': 0.95 },
}
const EMPTY_TRACK = { type: 'FeatureCollection', features: [] }
const TRACK_REFRESH_MS = 60000

function vesselKind(type) {
  const code = Number(type)
  if (code === 30) return { label: 'Fishing', color: '#34d399' }
  if (code >= 60 && code <= 69) return { label: 'Passenger', color: '#a78bfa' }
  if (code >= 70 && code <= 79) return { label: 'Cargo', color: '#38bdf8' }
  if (code >= 80 && code <= 89) return { label: 'Tanker', color: '#f59e0b' }
  if (code === 36) return { label: 'Sailing', color: '#34d399' }
  if (code === 37) return { label: 'Pleasure craft', color: '#34d399' }
  if (code >= 20 && code <= 89) return { label: 'Other vessel', color: '#fb7185' }
  return { label: 'Unknown type', color: '#94a3b8' }
}

function vesselCollection(features, selectedId) {
  return {
    type: 'FeatureCollection',
    features: features.map((feature) => {
      const properties = feature.properties ?? {}
      const kind = vesselKind(properties.type)
      return {
        ...feature,
        properties: {
          ...properties,
          color: kind.color,
          selected: String(properties.mmsi) === selectedId,
        },
      }
    }),
  }
}

function seenTime(feature) {
  const time = Date.parse(feature?.properties?.seen ?? '')
  return Number.isFinite(time) ? time : 0
}

function freshestFeature(first, second) {
  if (!first) return second ?? null
  if (!second) return first
  return seenTime(second) >= seenTime(first) ? second : first
}

function latestReportTime(...values) {
  return values
    .filter(Boolean)
    .reduce((latest, value) => {
      if (!latest) return value
      const currentTime = Date.parse(value)
      const latestTime = Date.parse(latest)
      return Number.isFinite(currentTime) && (!Number.isFinite(latestTime) || currentTime > latestTime) ? value : latest
    }, null)
}

function numberOrDash(value, suffix = '') {
  return value == null || !Number.isFinite(Number(value)) ? '—' : `${Number(value).toFixed(1)}${suffix}`
}

function displayTime(value) {
  if (!value) return 'Not broadcast'
  const time = new Date(value)
  return Number.isNaN(time.getTime()) ? String(value) : time.toLocaleString()
}

function displayEta(value) {
  if (!value) return 'Not broadcast'
  const raw = String(value).trim()
  const aisEta = /^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(raw)
  if (!aisEta) {
    const time = new Date(raw)
    return Number.isNaN(time.getTime()) ? raw : `${time.toISOString().slice(0, 16).replace('T', ' ')} UTC`
  }

  const [, monthText, dayText, hourText, minuteText] = aisEta
  const month = Number(monthText)
  const day = Number(dayText)
  const hour = Number(hourText)
  const minute = Number(minuteText)
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return 'Not broadcast'

  const now = Date.now()
  let year = new Date().getUTCFullYear()
  let timestamp = Date.UTC(year, month - 1, day, hour, minute)
  const date = new Date(timestamp)
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return 'Not broadcast'
  if (timestamp < now - 183 * 24 * 60 * 60 * 1000) {
    year += 1
    timestamp = Date.UTC(year, month - 1, day, hour, minute)
  }
  return `${new Date(timestamp).toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

export default function WaterLayer() {
  const map = useMap()
  const viewport = useViewport()
  const { user } = useAuth()
  const canRecordHistory = Boolean(user?.id && !user.mustChangePassword)
  const { selectedId, select, isFree } = useSelection()
  const [feed, setFeed] = useState({ features: [], state: 'loading', updatedAt: null, message: '' })
  const [detailsState, setDetailsState] = useState({ mmsi: null, data: null, error: '' })
  const [searchText, setSearchText] = useState('')
  const [searchState, setSearchState] = useState({ status: 'idle', features: [], error: '' })
  const [following, setFollowing] = useState(null)
  const [trackState, setTrackState] = useState({ mmsi: null, feature: null, status: 'idle', error: '' })
  const lastFeatures = useRef([])
  const failures = useRef(0)
  const followedFeatureRef = useRef(null)
  if (following && (selectedId == null ? !isFree : String(selectedId) !== following.mmsi)) setFollowing(null)
  const mmsi = selectedId == null ? (isFree ? following?.mmsi ?? null : null) : String(selectedId)
  const selectedIdRef = useRef(selectedId)
  const isFreeRef = useRef(isFree)
  useEffect(() => { selectedIdRef.current = selectedId; isFreeRef.current = isFree }, [selectedId, isFree])
  const selected = useMemo(() => {
    const areaFeature = feed.features.find((feature) => String(feature.properties?.mmsi) === mmsi) ?? null
    const followedFeature = following?.mmsi === mmsi ? following.feature : null
    return freshestFeature(areaFeature, followedFeature)
  }, [feed.features, following, mmsi])
  const detailsFeature = detailsState.mmsi === mmsi ? detailsState.data : null
  const properties = selected?.properties ?? detailsFeature?.properties ?? detailsFeature ?? {}
  const kind = vesselKind(properties.type)
  const details = detailsFeature?.properties ?? detailsFeature ?? {}
  const detailsError = detailsState.mmsi === mmsi ? detailsState.error : ''
  const isFollowing = following?.mmsi === mmsi
  const trail = trackState.mmsi === following?.mmsi && trackState.feature?.geometry
    ? { type: 'FeatureCollection', features: [trackState.feature] }
    : EMPTY_TRACK
  const mapFeatures = useMemo(() => {
    if (!following?.feature?.geometry) return feed.features
    const followedId = String(following.feature.properties?.mmsi)
    let found = false
    const features = feed.features.map((feature) => {
      if (String(feature.properties?.mmsi) !== followedId) return feature
      found = true
      return freshestFeature(feature, following.feature)
    })
    return found ? features : [...features, following.feature]
  }, [feed.features, following])
  const featureCollection = useMemo(() => vesselCollection(mapFeatures, mmsi), [mapFeatures, mmsi])

  useMapImage('water-ship', () => sdfIcon(SHIP_PATH))
  useGeoJsonSource('water-vessels', featureCollection ?? EMPTY_COLLECTION)
  useGeoJsonSource('water-vessel-trail', trail)
  useMapLayer(TRACK_LAYER)
  useMapLayer(SELECTED_LAYER)
  useMapLayer(VESSEL_LAYER)
  useMapClick('water-vessels-icons', (feature) => select(String(feature.properties.mmsi)))

  const refresh = useCallback(async (bbox, signal) => {
    const response = await fetch(`/api/water/vessels?bbox=${encodeURIComponent(bbox)}`, { signal })
    if (!response.ok) throw new Error(`AIS provider returned ${response.status}`)
    const payload = await response.json()
    return payload.features ?? []
  }, [])

  useEffect(() => {
    if (!viewport?.bounds) return undefined
    const bbox = viewBox(viewport.bounds)
    let active = true
    let controller
    let timer
    let requestId = 0
    let firstRequestForArea = true
    failures.current = 0

    const schedule = (delay) => {
      timer = window.setTimeout(load, delay)
    }

    const load = () => {
      if (document.hidden) {
        schedule(REFRESH_MS)
        return
      }
      const id = ++requestId
      if (firstRequestForArea) {
        firstRequestForArea = false
        setFeed((current) => ({ ...current, state: 'loading', message: '' }))
      }
      controller = new AbortController()
      refresh(bbox, controller.signal)
        .then((features) => {
          if (!active) return
          failures.current = 0
          lastFeatures.current = features
          setFeed({ features, state: 'live', updatedAt: new Date(), message: '' })
          if (isFreeRef.current && selectedIdRef.current == null && features.length) select(String(features[0].properties.mmsi))
        })
        .catch((error) => {
          if (!active || error.name === 'AbortError') return
          failures.current += 1
          if (failures.current >= ERROR_AFTER_FAILURES) {
            setFeed((current) => ({
              ...current,
              features: lastFeatures.current.length ? lastFeatures.current : current.features,
              state: 'error',
              message: 'AIS positions are unavailable. Check the API server connection.',
            }))
          }
        })
        .finally(() => {
          if (!active || id !== requestId) return
          const retryDelay = failures.current
            ? Math.min(30000, 5000 * (2 ** Math.min(failures.current - 1, 3)))
            : REFRESH_MS
          schedule(retryDelay)
        })
    }

    schedule(AREA_DEBOUNCE_MS)
    const onVisibility = () => {
      if (!document.hidden) {
        clearTimeout(timer)
        controller?.abort()
        load()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [viewport, refresh, select])

  async function submitSearch(event) {
    event.preventDefault()
    const query = searchText.trim()
    if (query.length < 2) {
      setSearchState({ status: 'error', features: [], error: 'Enter at least two characters.' })
      return
    }
    setSearchState({ status: 'loading', features: [], error: '' })
    try {
      const response = await fetch(`/api/water/vessels/search?q=${encodeURIComponent(query)}`)
      if (!response.ok) throw new Error(`Search returned ${response.status}`)
      const payload = await response.json()
      setSearchState({ status: 'done', features: payload.features ?? [], error: '' })
    } catch {
      setSearchState({ status: 'error', features: [], error: 'Vessel search is unavailable. Try again.' })
    }
  }

  function followVessel(feature) {
    const id = String(feature.properties?.mmsi ?? '')
    if (!/^\d{9}$/.test(id)) return
    followedFeatureRef.current = feature
    setFollowing({ mmsi: id, feature })
    select(id)
    if (feature.geometry?.type === 'Point' && Array.isArray(feature.geometry.coordinates)) {
      flyTo(map, feature.geometry.coordinates, 6)
    }
  }

  async function loadVessel(target, signal) {
    const id = String(target ?? '')
    if (!/^\d{9}$/.test(id)) return
    try {
      const response = await fetch(`/api/water/vessels/${encodeURIComponent(id)}`, { signal })
      if (!response.ok) throw new Error(`Vessel details returned ${response.status}`)
      const payload = await response.json()
      if (signal?.aborted) return
      const properties = payload.properties ?? payload
      const feature = payload.geometry
        ? payload
        : { type: 'Feature', geometry: null, properties: { ...properties, mmsi: id } }
      followedFeatureRef.current = feature
      setFollowing({ mmsi: id, feature })
      setDetailsState({ mmsi: id, data: properties, error: '' })
      select(id)
      if (feature.geometry?.type === 'Point' && Array.isArray(feature.geometry.coordinates)) {
        flyTo(map, feature.geometry.coordinates, 6)
      }
    } catch {
      if (signal?.aborted) return
      const feature = { type: 'Feature', geometry: null, properties: { mmsi: id } }
      followedFeatureRef.current = feature
      setFollowing({ mmsi: id, feature })
      setDetailsState({ mmsi: id, data: null, error: 'Reported voyage details are temporarily unavailable.' })
      select(id)
    }
  }

  useOpenRequest(loadVessel)

  function showZone(zone) {
    const corners = zone?.corners
    if (!Array.isArray(corners) || !corners.length) return
    const center = corners.reduce(
      (sum, [longitude, latitude]) => [sum[0] + longitude, sum[1] + latitude],
      [0, 0],
    ).map((value) => value / corners.length)
    flyTo(map, center, 7)
  }

  useEffect(() => {
    if (!following?.mmsi) return undefined
    let active = true
    let controller
    let timer
    const loadTrack = async () => {
      controller = new AbortController()
      setTrackState((current) => ({
        mmsi: following.mmsi,
        feature: current.mmsi === following.mmsi ? current.feature : null,
        status: 'loading',
        error: '',
      }))
      try {
        const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
        const response = await fetch(
          `/api/water/vessels/${encodeURIComponent(following.mmsi)}/track?from=${encodeURIComponent(from)}&interval=15m&limit=200`,
          { signal: controller.signal },
        )
        if (!response.ok) throw new Error(`Track request returned ${response.status}`)
        const feature = await response.json()
        if (active) setTrackState({ mmsi: following.mmsi, feature, status: 'loaded', error: '' })
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          setTrackState((current) => ({
            mmsi: following.mmsi,
            feature: current.mmsi === following.mmsi ? current.feature : null,
            status: 'error',
            error: 'Recent vessel track is unavailable.',
          }))
        }
      } finally {
        if (active) timer = window.setTimeout(loadTrack, TRACK_REFRESH_MS)
      }
    }
    loadTrack()
    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
    }
  }, [following?.mmsi])

  useEffect(() => {
    if (!mmsi) return undefined
    let active = true
    let controller
    let timer
    const refreshMs = isFollowing ? FOLLOW_POSITION_REFRESH_MS : DETAILS_REFRESH_MS

    async function loadDetails() {
      controller = new AbortController()
      try {
        const record = isFollowing && canRecordHistory ? '?record=1' : ''
        const response = await fetch(`/api/water/vessels/${encodeURIComponent(mmsi)}${record}`, { signal: controller.signal })
        if (!response.ok) throw new Error(`Vessel details returned ${response.status}`)
        const payload = await response.json()
        if (active) {
          setDetailsState({ mmsi, data: payload.properties ?? payload, error: '' })
          if (isFollowing && payload.geometry?.type === 'Point') {
            const previous = followedFeatureRef.current
            const latest = freshestFeature(previous, payload)
            const positionAdvanced = seenTime(payload) > seenTime(previous)
            followedFeatureRef.current = latest
            setFollowing((current) => current?.mmsi === mmsi ? { ...current, feature: latest } : current)
            if (positionAdvanced && latest === payload && !map.isMoving()) {
              map.easeTo({ center: payload.geometry.coordinates, duration: 900 })
            }
          }
        }
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          setDetailsState((current) => ({
            mmsi,
            data: current.mmsi === mmsi ? current.data : null,
            error: 'Reported voyage details are temporarily unavailable.',
          }))
        }
      } finally {
        if (active) timer = window.setTimeout(loadDetails, refreshMs)
      }
    }

    loadDetails()
    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
    }
  }, [mmsi, isFollowing, map, canRecordHistory])

  useReportStatus({ state: feed.state, updatedAt: feed.updatedAt, message: feed.message })

  const destination = details?.destination
    ?? details?.destination_reported
    ?? details?.particulars?.destination
    ?? 'Not reported'
  const eta = details?.eta ?? details?.eta_reported ?? details?.particulars?.eta
  const draught = details?.draught ?? details?.draft ?? details?.particulars?.draught ?? details?.particulars?.draft
  const lastUpdate = latestReportTime(details?.seen, details?.last_seen, properties.seen, properties.last_seen)

  return (
    <>
      <article className="card water-card">
        <form className="water-search" onSubmit={submitSearch}>
          <label htmlFor="water-vessel-search">Search vessel by name or MMSI</label>
          <div className="water-search-row">
            <input
              id="water-vessel-search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Name or 9-digit MMSI"
              minLength={2}
            />
            <button type="submit" disabled={searchState.status === 'loading'}>
              {searchState.status === 'loading' ? 'Searching…' : 'Search'}
            </button>
          </div>
          {searchState.error && <p className="water-inline-error" role="status">{searchState.error}</p>}
          {searchState.status === 'done' && searchState.features.length === 0 && (
            <p className="water-search-note">No matching vessels found.</p>
          )}
          {searchState.features.length > 0 && (
            <ul className="water-search-results">
              {searchState.features.slice(0, 8).map((feature) => {
                const result = feature.properties ?? {}
                return (
                  <li key={result.mmsi}>
                    <span>
                      <strong>{result.name || 'Unknown vessel'}</strong>
                      <small>MMSI {result.mmsi}{result.near ? ` · ${result.near}` : ''}</small>
                    </span>
                    <button type="button" onClick={() => followVessel(feature)}>Follow</button>
                  </li>
                )
              })}
            </ul>
          )}
        </form>

        <header className="details-header">
          <div>
            <h2 className="card-title">{properties.name || (selected ? 'Unknown vessel' : 'Vessels')}</h2>
            <p className="details-subtitle">{selected ? kind.label : 'Live AIS positions for the visible map area'}</p>
          </div>
          {selected && <span className="dot-tag" style={{ '--dot-color': kind.color }}>{kind.label}</span>}
        </header>

        {selected ? (
          <>
            <h3 className="water-section-title">Vessel and voyage details</h3>
            <dl className="data-grid">
              <div><dt>MMSI</dt><dd>{properties.mmsi}</dd></div>
              <div><dt>Vessel type</dt><dd>{kind.label}</dd></div>
              <div><dt>Speed</dt><dd>{numberOrDash(properties.sog, ' kn')}</dd></div>
              <div><dt>Course</dt><dd>{numberOrDash(properties.cog, '°')}</dd></div>
              <div className="water-destination"><dt>Reported destination</dt><dd>{destination}</dd></div>
              <div><dt>Estimated arrival</dt><dd>{displayEta(eta)}</dd></div>
              <div><dt>Reported draught</dt><dd>{draught == null ? 'Not broadcast' : `${draught} m`}</dd></div>
              <div className="water-destination"><dt>Last AIS update</dt><dd>{displayTime(lastUpdate)}</dd></div>
            </dl>
            <p className="card-note">
              {detailsError || `Vessel details refresh every ${isFollowing ? '5' : '15'} seconds. ${lastUpdate ? `Last reported ${displayTime(lastUpdate)}.` : ''}`}
            </p>
            <div className="water-follow-actions">
              {isFollowing
                ? <button type="button" onClick={() => setFollowing(null)}>Stop following</button>
                : <button type="button" onClick={() => selected && followVessel(selected)}>Follow vessel</button>}
            </div>
            {isFollowing && (
              <section className="water-track-summary" aria-live="polite">
                <h3 className="water-section-title">Recent path · last 7 days</h3>
                {trackState.status === 'error' && (
                  <p className="water-inline-error" role="status">
                    {trackState.error}{trackState.feature?.geometry ? ' Showing the last available path.' : ''}
                  </p>
                )}
                {trackState.status === 'error' && !trackState.feature
                  ? null
                  : trackState.mmsi !== mmsi || (trackState.status === 'loading' && !trackState.feature)
                    ? <p className="card-note">Loading vessel track…</p>
                    : trackState.feature?.geometry?.type === 'LineString'
                      ? <p className="card-note">{trackState.feature.properties?.points ?? trackState.feature.geometry.coordinates.length} reported positions shown as the yellow line on the map. Gaps may occur when receivers did not hear the vessel.</p>
                      : trackState.feature?.geometry?.type === 'Point'
                        ? <p className="card-note">One recent reported position is available; there are not enough points to draw a path.</p>
                        : <p className="card-note">No recent path is available for this vessel in the AIS network.</p>}
              </section>
            )}
          </>
        ) : (
          <p className="card-note">
            {feed.state === 'loading'
              ? 'Loading vessel positions…'
              : feed.state === 'error'
                ? 'The AIS service is not reachable from the API server.'
                : 'No vessels reported in this area. Pan or zoom to a busier shipping area.'}
          </p>
        )}
        {feed.features.length > 0 && <p className="card-note">{feed.features.length} vessels in view · Open Waters AIS</p>}
        <div className="water-type-legend" aria-label="Vessel type colors">
          <span><i className="cargo" />Cargo</span>
          <span><i className="tanker" />Tanker</span>
          <span><i className="passenger" />Passenger</span>
          <span><i className="fishing" />Fishing</span>
          <span><i className="other" />Other vessel</span>
          <span><i className="unknown" />Unknown</span>
        </div>
        <p className="card-note water-attribution">
          AIS data from <a href="https://openwaters.io/ais/" target="_blank" rel="noreferrer">Open Waters</a>
        </p>
      </article>

      {selected?.geometry?.coordinates && <MapLabel lngLat={selected.geometry.coordinates}>
        <span className="globe-label-key">{properties.name || 'Unknown vessel'}</span>
        <span className="globe-label-value">MMSI {properties.mmsi}</span>
      </MapLabel>}
      <WaterZones onShowVessel={loadVessel} onShowZone={showZone} />
      <WaterWatchlist selected={selected} onShowVessel={loadVessel} />
    </>
  )
}

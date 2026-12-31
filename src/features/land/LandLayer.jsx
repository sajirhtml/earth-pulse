import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flyTo, useMap, useViewport } from '../../shared/map/mapContext'
import { sdfIcon, suppressMapFeatureClicks, useGeoJsonSource, useMapClick, useMapImage, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import Hud from '../../shared/layers/Hud'
import { useAuth } from '../../shared/auth/authContext'
import { useReportStatus, useSelection } from '../../shared/layers/layerContext'
import {
  buildLocationGeoJson,
  distanceMetres,
  formatAccuracy,
  formatCoord,
  formatSpeed,
} from './location'
import {
  INCIDENT_REPORT_RADIUS_METRES,
  buildIncidentGeoJson,
  buildTrafficGeoJson,
  countIncidentsByType,
  defaultIncidentFilter,
  filterIncidents,
  incidentMeta,
  roadCenter,
  statusLabel,
} from './traffic'
import useAddress from './useAddress'
import useFollowLocation from './useFollowLocation'
import useLocation from './useLocation'
import useTraffic from './useTraffic'
import LocationHud from './components/LocationHud'
import FollowBanner from './components/FollowBanner'
import TrafficCard from './components/TrafficCard'
import Module3Card from './components/Module3Card'
import { PLACE_TYPES } from './places'
import './land.css'

const DHAKA_CENTER = [90.408, 23.782]
const TRAFFIC_RADIUS_M = INCIDENT_REPORT_RADIUS_METRES

function segmentNearMe(position, feature) {
  if (!position?.lngLat) return false
  const coords = feature?.geometry?.coordinates
  if (!Array.isArray(coords)) return false
  return coords.some(
    (point) =>
      Array.isArray(point) &&
      point.length >= 2 &&
      distanceMetres(position.lngLat, [point[0], point[1]]) <= TRAFFIC_RADIUS_M,
  )
}

function incidentNearMe(position, incident) {
  if (!position?.lngLat) return false
  return (
    distanceMetres(position.lngLat, [incident.longitude, incident.latitude]) <= TRAFFIC_RADIUS_M
  )
}

// Layer specs live outside the component because useMapLayer reads them once.
// Traffic lines sit underneath the user's location marker and incident pins.
const TRAFFIC_CASING_LAYER = {
  id: 'land-traffic-casing',
  type: 'line',
  source: 'land-traffic',
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': '#0b1112',
    'line-width': ['interpolate', ['linear'], ['zoom'], 8, 5, 13, 9],
    'line-opacity': 0.7,
  },
}

const TRAFFIC_FLOW_LAYER = {
  id: 'land-traffic-flow',
  type: 'line',
  source: 'land-traffic',
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': [
      'case',
      ['get', 'selected'],
      '#ffffff',
      ['get', 'showFlow'],
      ['get', 'color'],
      '#8a9a9d',
    ],
    'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 13, 5],
    'line-opacity': 0.92,
  },
}

const ACCURACY_FILL_LAYER = {
  id: 'land-accuracy-fill',
  type: 'fill',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Polygon'],
  paint: {
    'fill-color': '#6fc2c9',
    'fill-opacity': 0.16,
  },
}

const ACCURACY_RING_LAYER = {
  id: 'land-accuracy-ring',
  type: 'line',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Polygon'],
  paint: {
    'line-color': '#6fc2c9',
    'line-opacity': 0.55,
    'line-width': 1.5,
  },
}

const ME_HALO_LAYER = {
  id: 'land-me-halo',
  type: 'circle',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: {
    'circle-radius': 14,
    'circle-color': '#6fc2c9',
    'circle-opacity': 0.24,
  },
}

const ME_MARKER_LAYER = {
  id: 'land-me-marker',
  type: 'circle',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: {
    'circle-radius': 7,
    'circle-color': '#6fc2c9',
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 2.5,
  },
}

const INCIDENT_SELECTED_LAYER = {
  id: 'land-incidents-selected',
  type: 'circle',
  source: 'land-incidents',
  filter: ['==', ['get', 'selected'], true],
  paint: {
    'circle-radius': 16,
    'circle-color': 'rgba(255, 255, 255, 0.14)',
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 1.5,
  },
}

const INCIDENT_POINT_LAYER = {
  id: 'land-incidents-points',
  type: 'circle',
  source: 'land-incidents',
  paint: {
    'circle-radius': ['case', ['get', 'selected'], 9, 7],
    'circle-color': ['get', 'color'],
    'circle-stroke-color': '#0b1112',
    'circle-stroke-width': 2,
  },
}

const PLACE_POINT_LAYER = {
  id: 'land-place-points',
  type: 'symbol',
  source: 'land-module3',
  filter: ['==', ['get', 'kind'], 'place'],
  layout: {
    'icon-image': ['get', 'icon'],
    'icon-size': 0.62,
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  },
  paint: {
    'icon-color': ['get', 'color'],
    'icon-halo-color': '#0b1112',
    'icon-halo-width': 1.5,
  },
}

const PLACE_DRAFT_LAYER = {
  id: 'land-place-draft',
  type: 'circle',
  source: 'land-module3',
  filter: ['==', ['get', 'kind'], 'place-draft'],
  paint: {
    'circle-radius': 10,
    'circle-color': '#d9a35f',
    'circle-stroke-color': '#0b1112',
    'circle-stroke-width': 2,
  },
}

const ROUTE_CASING_LAYER = {
  id: 'land-route-casing',
  type: 'line',
  source: 'land-module3',
  filter: ['==', ['get', 'kind'], 'route'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#0b1112', 'line-width': 9, 'line-opacity': 0.82 },
}

const ROUTE_LINE_LAYER = {
  id: 'land-route-line',
  type: 'line',
  source: 'land-module3',
  filter: ['==', ['get', 'kind'], 'route'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 5, 'line-opacity': 0.95 },
}

const TRIP_LINE_LAYER = {
  id: 'land-trip-line',
  type: 'line',
  source: 'land-module3',
  filter: ['==', ['get', 'kind'], 'trip'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#d9a35f', 'line-width': 4, 'line-opacity': 0.9 },
}

const SHARED_LOCATION_LAYER = {
  id: 'land-shared-location',
  type: 'circle',
  source: 'land-module3',
  filter: ['==', ['get', 'kind'], 'viewer'],
  paint: {
    'circle-radius': 9,
    'circle-color': '#6fc2c9',
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 3,
  },
}

function formatTime(date) {
  return date ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
}

function formatPair([lng, lat]) {
  const latPart = formatCoord(lat, 'lat')
  const lngPart = formatCoord(lng, 'lng')
  return `${latPart.number} ${latPart.hemisphere}, ${lngPart.number} ${lngPart.hemisphere}`
}

export default function LandLayer() {
  const map = useMap()
  const viewport = useViewport()
  const { selectedId, select, isFree } = useSelection()
  const { position, status, error, retry } = useLocation()
  const { following, stopFollowing, toggleFollow } = useFollowLocation(map, position?.lngLat)
  const addressInfo = useAddress(position?.lngLat)
  const traffic = useTraffic(position?.lngLat)
  const [enabledTypes, setEnabledTypes] = useState(defaultIncidentFilter)
  const [showFlow, setShowFlow] = useState(true)
  const [showAllTraffic, setShowAllTraffic] = useState(false)
  const [moduleData, setModuleData] = useState({ places: [], route: null, trips: [], viewer: null, recordingPath: [] })
  const [selectedTrip, setSelectedTrip] = useState(null)
  const [placePickMode, setPlacePickMode] = useState(false)
  const [pickedPlaceCoords, setPickedPlaceCoords] = useState(null)
  // What someone saved is private: when they log out, take it off the map.
  const { user } = useAuth()
  const accountId = user?.id ?? null
  const [shownFor, setShownFor] = useState(accountId)
  if (shownFor !== accountId) {
    setShownFor(accountId)
    setSelectedTrip(null)
    setPlacePickMode(false)
    setPickedPlaceCoords(null)
  }
  const handleModuleData = useCallback((data) => setModuleData(data), [])
  const beginPlacePick = useCallback(() => {
    setPickedPlaceCoords(null)
    setPlacePickMode(true)
  }, [])
  const clearPickedPlace = useCallback(() => setPickedPlaceCoords(null), [])
  const handleMapPlacePick = useCallback((event) => {
    if (!placePickMode) return
    setPickedPlaceCoords([event.lngLat.lng, event.lngLat.lat])
    setPlacePickMode(false)
  }, [placePickMode])

  useEffect(() => {
    map.on('click', handleMapPlacePick)
    if (placePickMode) map.getCanvas().style.cursor = 'crosshair'
    return () => {
      map.off('click', handleMapPlacePick)
      if (map.getCanvas().style.cursor === 'crosshair') map.getCanvas().style.cursor = ''
    }
  }, [map, handleMapPlacePick, placePickMode])

  // While choosing a spot, a click shouldn't also select a plane or a ship.
  useEffect(() => (placePickMode ? suppressMapFeatureClicks(map) : undefined), [map, placePickMode])

  // Auto-select our marker once when a fix arrives and no other layer owns the selection.
  const isFreeRef = useRef(isFree)
  const autoSelectedRef = useRef(false)
  useEffect(() => {
    isFreeRef.current = isFree
  }, [isFree])
  useEffect(() => {
    if (position && !autoSelectedRef.current) {
      autoSelectedRef.current = true
      if (isFreeRef.current) select('me')
    }
  }, [position, select])

  const selectedIncidentId =
    typeof selectedId === 'string' && selectedId.startsWith('incident:')
      ? selectedId.slice('incident:'.length)
      : null
  const selectedRoadId =
    typeof selectedId === 'string' && selectedId.startsWith('road:')
      ? selectedId.slice('road:'.length)
      : null

  const useNearby = Boolean(position) && !showAllTraffic
  const localSegments = useMemo(
    () => (useNearby ? traffic.segments.filter((seg) => segmentNearMe(position, seg)) : traffic.segments),
    [traffic.segments, position, useNearby],
  )
  const localIncidents = useMemo(
    () => (useNearby ? traffic.incidents.filter((item) => incidentNearMe(position, item)) : traffic.incidents),
    [traffic.incidents, position, useNearby],
  )
  const filteredIncidents = useMemo(
    () => filterIncidents(localIncidents, enabledTypes),
    [localIncidents, enabledTypes],
  )
  const incidentCounts = useMemo(
    () => countIncidentsByType(localIncidents),
    [localIncidents],
  )
  const selectedIncident = useMemo(
    () =>
      selectedIncidentId
        ? filteredIncidents.find((item) => String(item.id) === selectedIncidentId) ?? null
        : null,
    [filteredIncidents, selectedIncidentId],
  )
  const selectedRoad = useMemo(
    () =>
      selectedRoadId
        ? localSegments.find((item) => String(item.properties?.id) === selectedRoadId) ?? null
        : null,
    [localSegments, selectedRoadId],
  )
  const selectedRoadCoord = selectedRoad ? roadCenter(selectedRoad) : null

  const feedState =
    traffic.error || status === 'error'
      ? 'error'
      : traffic.feedState === 'idle' // waiting for a location, or for the first answer
        ? 'loading'
        : traffic.feedState

  useReportStatus({
    state: feedState,
    updatedAt: traffic.updatedAt ?? position?.updatedAt ?? null,
    message: error || traffic.error || traffic.message,
    summary: useNearby
      ? `${localSegments.length} roads · ${filteredIncidents.length} incidents within 5 km`
      : `${localSegments.length} roads · ${filteredIncidents.length} incidents`,
  })

  const trafficGeoJson = useMemo(
    () => buildTrafficGeoJson(localSegments, selectedRoadId, showFlow),
    [localSegments, selectedRoadId, showFlow],
  )
  const geoJson = useMemo(() => buildLocationGeoJson(position), [position])
  const incidentGeoJson = useMemo(
    () => buildIncidentGeoJson(localIncidents, enabledTypes, selectedIncidentId),
    [localIncidents, enabledTypes, selectedIncidentId],
  )
  const moduleGeoJson = useMemo(() => {
    const features = []
    for (const place of moduleData.places) {
      const category = Object.hasOwn(PLACE_TYPES, place.category) ? place.category : 'other'
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: place.lngLat },
        properties: {
          kind: 'place',
          name: place.name,
          id: place.id,
          icon: `land-place-${category}`,
          color: PLACE_TYPES[category].color,
        },
      })
    }
    if (moduleData.route?.coordinates?.length >= 2) {
      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: moduleData.route.coordinates },
        properties: { kind: 'route' },
      })
    }
    const tripPath = selectedTrip?.path?.length >= 2
      ? selectedTrip.path
      : moduleData.recordingPath?.length >= 2
        ? moduleData.recordingPath
        : null
    if (tripPath) {
      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: tripPath },
        properties: { kind: 'trip' },
      })
    }
    if (moduleData.viewer?.lngLat) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: moduleData.viewer.lngLat },
        properties: { kind: 'viewer' },
      })
    }
    if (moduleData.placeDraft) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: moduleData.placeDraft },
        properties: { kind: 'place-draft' },
      })
    }
    return { type: 'FeatureCollection', features }
  }, [moduleData, selectedTrip])

  useMapImage('land-place-home', () => sdfIcon(PLACE_TYPES.home.iconPath))
  useMapImage('land-place-school', () => sdfIcon(PLACE_TYPES.school.iconPath))
  useMapImage('land-place-restaurant', () => sdfIcon(PLACE_TYPES.restaurant.iconPath))
  useMapImage('land-place-work', () => sdfIcon(PLACE_TYPES.work.iconPath))
  useMapImage('land-place-other', () => sdfIcon(PLACE_TYPES.other.iconPath))

  // Always in order: source -> layers (bottom to top) -> click handler.
  useGeoJsonSource('land-traffic', trafficGeoJson)
  useMapLayer(TRAFFIC_CASING_LAYER)
  useMapLayer(TRAFFIC_FLOW_LAYER)
  useMapClick('land-traffic-flow', (feature) => {
    if (feature.properties?.id != null) select(`road:${feature.properties.id}`)
  })

  useGeoJsonSource('land-me', geoJson)
  useMapLayer(ACCURACY_FILL_LAYER)
  useMapLayer(ACCURACY_RING_LAYER)
  useMapLayer(ME_HALO_LAYER)
  useMapLayer(ME_MARKER_LAYER)
  useMapClick('land-me-marker', () => select('me'))

  useGeoJsonSource('land-incidents', incidentGeoJson)
  useMapLayer(INCIDENT_SELECTED_LAYER)
  useMapLayer(INCIDENT_POINT_LAYER)
  useMapClick('land-incidents-points', (feature) => {
    if (feature.properties?.id != null) select(`incident:${feature.properties.id}`)
  })

  useGeoJsonSource('land-module3', moduleGeoJson)
  useMapLayer(PLACE_DRAFT_LAYER)
  useMapLayer(PLACE_POINT_LAYER)
  useMapLayer(ROUTE_CASING_LAYER)
  useMapLayer(ROUTE_LINE_LAYER)
  useMapLayer(TRIP_LINE_LAYER)
  useMapLayer(SHARED_LOCATION_LAYER)

  const handleFollowToggle = () => {
    if (!following) select('me')
    toggleFollow()
  }

  const handleCenter = () => {
    if (!position) return
    select('me')
    flyTo(map, position.lngLat, 13)
  }

  const handleFocusTraffic = () => {
    const target = roadCenter(localSegments[0] ?? traffic.segments[0]) ?? position?.lngLat ?? DHAKA_CENTER
    if (!position || localSegments.length === 0) setShowAllTraffic(true)
    flyTo(map, target, 12)
  }

  const handleToggleType = (typeId) => {
    setEnabledTypes((current) => {
      const next = new Set(current)
      if (next.has(typeId)) next.delete(typeId)
      else next.add(typeId)
      return next
    })
  }

  const handleSelectIncident = (item) => {
    if (!item) {
      select(position ? 'me' : null)
      return
    }
    select(`incident:${item.id}`)
    flyTo(map, [item.longitude, item.latitude], 14)
  }

  const handleSelectRoad = (seg, center) => {
    if (!seg) {
      select(position ? 'me' : null)
      return
    }
    select(`road:${seg.properties.id}`)
    if (center) flyTo(map, center, 13)
  }

  const handleTripDeleted = (id) => setSelectedTrip((trip) => (trip?.id === id ? null : trip))

  const handleViewModuleItem = (trip, place) => {
    if (trip) {
      setSelectedTrip(trip)
      const path = Array.isArray(trip.path) ? trip.path : []
      if (path.length) {
        const first = path[0]
        flyTo(map, first, 13)
      }
    } else if (place) {
      setSelectedTrip(null)
      flyTo(map, [place.longitude, place.latitude], 14)
    }
  }

  const tagLabel = following ? 'Following' : status === 'live' ? 'Live' : status === 'error' ? 'Unavailable' : 'Locating'
  const tagColor = status === 'error' ? 'var(--critical)' : status === 'live' ? 'var(--accent)' : 'var(--warning)'
  const subtitle = addressInfo.locality
    ? [addressInfo.locality, addressInfo.country].filter(Boolean).join(', ')
    : status === 'live'
      ? 'Live GPS position'
      : 'Waiting for browser location'

  const addressText = addressInfo.address
    || addressInfo.error
    || (position ? 'Looking up address…' : 'Address appears once your location is found.')

  const defaultReportCoords =
    viewport?.center
      ? [viewport.center.lng, viewport.center.lat]
      : position?.lngLat ?? DHAKA_CENTER

  return (
    <>
      {position && selectedId === 'me' && (
        <>
          <MapLabel lngLat={position.lngLat}>
            <span className="globe-label-key">You</span>
            <span className="globe-label-value">{formatAccuracy(position.accuracy)}</span>
          </MapLabel>
          <Hud>
            <LocationHud position={position} />
          </Hud>
        </>
      )}

      {selectedIncident && (
        <MapLabel
          key={`inc-${selectedIncident.id}`}
          lngLat={[selectedIncident.longitude, selectedIncident.latitude]}
        >
          <span className="globe-label-key">{incidentMeta(selectedIncident.type).label}</span>
          <span className="globe-label-value">{selectedIncident.title}</span>
        </MapLabel>
      )}

      {selectedRoad && selectedRoadCoord && (
        <MapLabel key={`road-${selectedRoad.properties.id}`} lngLat={selectedRoadCoord}>
          <span className="globe-label-key">{statusLabel(selectedRoad.properties.status)}</span>
          <span className="globe-label-value">
            {selectedRoad.properties.name} · {Math.round(selectedRoad.properties.speedKmh)} km/h
          </span>
        </MapLabel>
      )}

      {moduleData.viewer?.lngLat && (
        <MapLabel lngLat={moduleData.viewer.lngLat}>
          <span className="globe-label-key">Shared location</span>
          <span className="globe-label-value">Live</span>
        </MapLabel>
      )}

      {moduleData.placeDraft && (
        <MapLabel lngLat={moduleData.placeDraft}>
          <span className="globe-label-key">New saved place</span>
          <span className="globe-label-value">Selected spot</span>
        </MapLabel>
      )}

      {placePickMode && (
        <div className="glass land-pick-banner" role="status">
          Click the map to choose where to save this place
          <button type="button" className="ghost-button" onClick={() => setPlacePickMode(false)}>Cancel</button>
        </div>
      )}

      {following && position && (
        <FollowBanner
          label={addressInfo.locality || 'your location'}
          onStop={stopFollowing}
        />
      )}

      <article className="card land-card">
        <header className="details-header">
          <div>
            <h2 className="details-title">Your location</h2>
            <p className="details-subtitle">{subtitle}</p>
          </div>
          <span className="dot-tag" style={{ '--dot-color': tagColor }}>
            {tagLabel}
          </span>
        </header>

        {error && (
          <>
            <p className="card-note" role="status">{error}</p>
            <div className="land-actions">
              <button type="button" className="ghost-button" onClick={retry}>
                Retry location
              </button>
            </div>
          </>
        )}

        {position && (
          <>
            <div className="land-address-box">
              <div className="land-address-label">Current address</div>
              <p className={`land-address-text${addressInfo.address ? '' : ' is-muted'}`}>
                {addressText}
              </p>
              {addressInfo.address && (
                <p className="land-address-attrib">{addressInfo.attribution}</p>
              )}
            </div>

            <dl className="data-grid">
              <div><dt>Coordinates</dt><dd>{formatPair(position.lngLat)}</dd></div>
              <div><dt>Accuracy</dt><dd>{formatAccuracy(position.accuracy)}</dd></div>
              <div><dt>Speed</dt><dd>{formatSpeed(position.speed)}</dd></div>
              <div><dt>Updated</dt><dd>{formatTime(position.updatedAt)}</dd></div>
            </dl>

            <div className="land-actions">
              <button
                type="button"
                className={following ? 'ghost-button' : 'ghost-button land-follow-button'}
                onClick={handleFollowToggle}
              >
                {following ? 'Stop following' : 'Follow my location'}
              </button>
              {!following && (
                <button type="button" className="ghost-button" onClick={handleCenter}>
                  Center on me
                </button>
              )}
            </div>

            <p className="card-note">
              {following
                ? 'Map stays centered as you move. Drag the map to stop.'
                : 'Turn on Follow mode to keep the map centered as you move.'}
            </p>
          </>
        )}

        {!position && !error && (
          <p className="card-note">Finding your location…</p>
        )}
      </article>

        <Module3Card
          key={accountId ?? 'visitor'}
          position={position}
          onViewTrip={handleViewModuleItem}
          onTripDeleted={handleTripDeleted}
          onMapData={handleModuleData}
          onBeginPlacePick={beginPlacePick}
          pickedPlaceCoords={pickedPlaceCoords}
          onClearPickedPlace={clearPickedPlace}
        />

      <TrafficCard
        loading={traffic.loading}
        error={traffic.error}
        feedState={traffic.feedState}
        isDemo={traffic.isDemo}
        message={traffic.message}
        segments={localSegments}
        incidents={localIncidents}
        history={traffic.history}
        onLocateHistory={(item) => flyTo(map, [item.longitude, item.latitude], 14)}
        filteredIncidents={filteredIncidents}
        counts={incidentCounts}
        enabledTypes={enabledTypes}
        onToggleType={handleToggleType}
        selectedIncident={selectedIncident}
        selectedRoad={selectedRoad}
        onSelectIncident={handleSelectIncident}
        onSelectRoad={handleSelectRoad}
        onFocusTraffic={handleFocusTraffic}
        onReportIncident={traffic.reportIncident}
        onRemoveIncident={traffic.removeIncident}
        defaultCoords={defaultReportCoords}
        userCoords={position?.lngLat}
        nearbyOnly={useNearby}
        showFlow={showFlow}
        onToggleFlow={() => setShowFlow((v) => !v)}
      />
    </>
  )
}

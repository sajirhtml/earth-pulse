import { useMemo } from 'react'
import { EMPTY_COLLECTION, sdfIcon, useGeoJsonSource, useMapClick, useMapImage, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import TargetLock from '../../shared/map/TargetLock'
import { PLANE_PATH, altitudeBand, formatAltitude, projectedTrack } from './aircraft'

const TRACK_LAYER = {
  id: 'air-track',
  type: 'line',
  source: 'air-track',
  layout: { 'line-cap': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 1.6, 'line-opacity': 0.85, 'line-dasharray': [2, 2.5] },
}

// Where the followed aircraft has been: a solid line with a dot at each reported position.
const TRAIL_LAYER = {
  id: 'air-trail',
  type: 'line',
  source: 'air-trail',
  filter: ['==', ['geometry-type'], 'LineString'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 3 },
}

const TRAIL_POINTS_LAYER = {
  id: 'air-trail-points',
  type: 'circle',
  source: 'air-trail',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: { 'circle-radius': 3, 'circle-color': '#cfe3e4' },
}

// A solid ring around aircraft on the user's watchlist.
const WATCHED_LAYER = {
  id: 'air-watched',
  type: 'circle',
  source: 'air-aircraft',
  filter: ['==', ['get', 'watched'], true],
  paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 4, 6, 13],
    'circle-color': 'rgba(228, 237, 237, 0.14)',
    'circle-stroke-color': '#e4eded',
    'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 1, 6, 2],
    'circle-pitch-alignment': 'map',
  },
}

const PLANES_LAYER = {
  id: 'air-planes',
  type: 'symbol',
  source: 'air-aircraft',
  layout: {
    'icon-image': 'air-plane',
    'icon-rotate': ['get', 'heading'],
    'icon-rotation-alignment': 'map',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    // From far away they shrink to sparks, or they would cover each other
    'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.12, 3, 0.22, 6, 0.75, 10, 1],
    'symbol-sort-key': ['case', ['get', 'selected'], 1, 0],
  },
  paint: {
    'icon-color': ['case', ['get', 'selected'], '#ffffff', ['get', 'color']],
    'icon-halo-color': 'rgba(0, 0, 0, 0.6)',
    'icon-halo-width': 1,
  },
}

const createPlaneIcon = () => sdfIcon(PLANE_PATH)

function trailFeatures(trail) {
  const positions = trail.map((point) => point.position)
  const features = positions.slice(0, -1).map((coordinates) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: {},
  }))
  if (positions.length > 1) {
    features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: positions }, properties: {} })
  }
  return { type: 'FeatureCollection', features }
}

/**
 * Draws aircraft (ringed if on the watchlist), brackets and a label on the selected one, and
 * a line for it: the trail behind it while followed, otherwise the projected heading ahead.
 */
export default function AircraftMap({ aircraft, selected, trail, watchedIds, onSelect }) {
  const selectedId = selected?.icao24

  const planes = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: aircraft.map((item) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [item.longitude, item.latitude] },
        properties: {
          icao24: item.icao24,
          heading: item.heading ?? 0,
          color: altitudeBand(item.altitude).color,
          selected: item.icao24 === selectedId,
          watched: watchedIds.has(item.icao24),
        },
      })),
    }),
    [aircraft, selectedId, watchedIds],
  )

  const track = useMemo(
    () =>
      !trail && selected && !selected.onGround && selected.speed
        ? { type: 'Feature', geometry: { type: 'LineString', coordinates: projectedTrack(selected) }, properties: {} }
        : EMPTY_COLLECTION,
    [selected, trail],
  )

  const path = useMemo(() => (trail ? trailFeatures(trail) : EMPTY_COLLECTION), [trail])

  useMapImage('air-plane', createPlaneIcon)
  useGeoJsonSource('air-track', track)
  useGeoJsonSource('air-trail', path)
  useGeoJsonSource('air-aircraft', planes)
  useMapLayer(TRACK_LAYER)
  useMapLayer(TRAIL_LAYER)
  useMapLayer(TRAIL_POINTS_LAYER)
  useMapLayer(WATCHED_LAYER)
  useMapLayer(PLANES_LAYER)
  useMapClick('air-planes', (feature) => onSelect(feature.properties.icao24))

  if (!selected) return null
  // The key makes these new ones for every aircraft, so they lock on and open again.
  const lngLat = [selected.longitude, selected.latitude]
  return (
    <>
      <TargetLock key={`lock-${selectedId}`} lngLat={lngLat} />
      <MapLabel key={`label-${selectedId}`} lngLat={lngLat} offsetX={28}>
        <span className="globe-label-key">{selected.callsign}</span>
        <span className="globe-label-value">{formatAltitude(selected.altitude)}</span>
      </MapLabel>
    </>
  )
}

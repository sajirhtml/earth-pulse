import { useMemo } from 'react'
import { EMPTY_COLLECTION, sdfIcon, useGeoJsonSource, useMapClick, useMapImage, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import TargetLock from '../../shared/map/TargetLock'
import Hud from '../../shared/layers/Hud'
import TelemetryHud from './components/TelemetryHud'
import useGlide from './useGlide'
import { unwrap } from './trail'
import { PLANE_PATH, altitudeBand, formatAltitude, projectedTrack } from './aircraft'

const TRACK_LAYER = {
  id: 'air-track',
  type: 'line',
  source: 'air-track',
  layout: { 'line-cap': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 1.6, 'line-opacity': 0.85, 'line-dasharray': [2, 2.5] },
}

// Where the followed aircraft has been: a line that fades out behind it, with a soft glow around
// it and a dot at each reported position. line-progress runs from 0 at the oldest end to 1 at the
// plane, and MapLibre only works it out for a source with lineMetrics.
const TRAIL_SOURCE = { lineMetrics: true }
const fadingLine = (id, light, paint) => ({
  id,
  type: 'line',
  source: 'air-trail',
  filter: ['==', ['geometry-type'], 'LineString'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-gradient': [
      'interpolate', ['linear'], ['line-progress'],
      0, 'rgba(111, 194, 201, 0)',
      1, `rgba(111, 194, 201, ${light})`,
    ],
    ...paint,
  },
})
const TRAIL_GLOW_LAYER = fadingLine('air-trail-glow', 0.5, { 'line-width': 14, 'line-blur': 12 })
const TRAIL_LAYER = fadingLine('air-trail', 1, { 'line-width': 3 })

const TRAIL_POINTS_LAYER = {
  id: 'air-trail-points',
  type: 'circle',
  source: 'air-trail',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: { 'circle-radius': 2.5, 'circle-color': '#cfe3e4', 'circle-opacity': ['get', 'share'] },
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

// The reported positions, and on to where the plane is drawn.
function trailFeatures(trail, [lng, lat]) {
  const positions = trail.map((point) => point.position)
  const dots = positions.map((coordinates, index) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: { share: (index + 1) / positions.length }, // fades out along with the line
  }))
  const line = [...positions, [unwrap(lng, positions.at(-1)[0]), lat]]
  return {
    type: 'FeatureCollection',
    features: [...dots, { type: 'Feature', geometry: { type: 'LineString', coordinates: line }, properties: {} }],
  }
}

/**
 * Draws aircraft (ringed if on the watchlist), brackets and a label on the selected one, and
 * a line for it: the trail behind it while followed, otherwise the projected heading ahead.
 * Between two reports they fly on (useGlide), and so do the numbers in the readout, which is why
 * that's here as well.
 */
export default function AircraftMap({ aircraft, selected, trail, watchedIds, onSelect }) {
  const selectedId = selected?.icao24
  const drawn = useGlide(aircraft)
  // Where the selected one is drawn. One that has only just come in isn't among them yet.
  const { longitude, latitude } = drawn.find((item) => item.icao24 === selectedId) ?? selected ?? {}

  const planes = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: drawn.map((item) => ({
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
    [drawn, selectedId, watchedIds],
  )

  const track = useMemo(
    () =>
      !trail && selected && !selected.onGround && selected.speed && selected.heading != null
        ? {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: projectedTrack({ ...selected, longitude, latitude }) },
            properties: {},
          }
        : EMPTY_COLLECTION,
    [selected, longitude, latitude, trail],
  )

  const path = useMemo(
    () => (trail && selected ? trailFeatures(trail, [longitude, latitude]) : EMPTY_COLLECTION),
    [trail, selected, longitude, latitude],
  )

  useMapImage('air-plane', createPlaneIcon)
  useGeoJsonSource('air-track', track)
  useGeoJsonSource('air-trail', path, TRAIL_SOURCE)
  useGeoJsonSource('air-aircraft', planes)
  useMapLayer(TRACK_LAYER)
  useMapLayer(TRAIL_GLOW_LAYER)
  useMapLayer(TRAIL_LAYER)
  useMapLayer(TRAIL_POINTS_LAYER)
  useMapLayer(WATCHED_LAYER)
  useMapLayer(PLANES_LAYER)
  useMapClick('air-planes', (feature) => onSelect(feature.properties.icao24))

  if (!selected) return null
  // The key makes these new ones for every aircraft, so they lock on and open again.
  const lngLat = [longitude, latitude]
  return (
    <>
      <Hud>
        <TelemetryHud aircraft={selected} position={lngLat} />
      </Hud>
      <TargetLock key={`lock-${selectedId}`} lngLat={lngLat} />
      <MapLabel key={`label-${selectedId}`} lngLat={lngLat} offsetX={28}>
        <span className="globe-label-key">{selected.callsign}</span>
        <span className="globe-label-value">{formatAltitude(selected.altitude)}</span>
      </MapLabel>
    </>
  )
}

import { useMemo } from 'react'
import { EMPTY_COLLECTION, sdfIcon, useGeoJsonSource, useMapClick, useMapImage, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import { PLANE_PATH, altitudeBand, formatAltitude, projectedTrack } from './aircraft'

const TRACK_LAYER = {
  id: 'air-track',
  type: 'line',
  source: 'air-track',
  layout: { 'line-cap': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 1.6, 'line-opacity': 0.85, 'line-dasharray': [2, 2.5] },
}

const HALO_LAYER = {
  id: 'air-halo',
  type: 'circle',
  source: 'air-aircraft',
  filter: ['==', ['get', 'selected'], true],
  paint: {
    'circle-radius': 17,
    'circle-color': 'rgba(111, 194, 201, 0.12)',
    'circle-stroke-color': '#6fc2c9',
    'circle-stroke-width': 1,
    'circle-stroke-opacity': 0.7,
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
    'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.45, 6, 0.75, 10, 1],
    'symbol-sort-key': ['case', ['get', 'selected'], 1, 0],
  },
  paint: {
    'icon-color': ['case', ['get', 'selected'], '#ffffff', ['get', 'color']],
    'icon-halo-color': 'rgba(0, 0, 0, 0.6)',
    'icon-halo-width': 1,
  },
}

const createPlaneIcon = () => sdfIcon(PLANE_PATH)

/** Draws aircraft, the selected aircraft's halo, label and projected heading line on the globe. */
export default function AircraftMap({ aircraft, selected, onSelect }) {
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
        },
      })),
    }),
    [aircraft, selectedId],
  )

  const track = useMemo(
    () =>
      selected && !selected.onGround && selected.speed
        ? { type: 'Feature', geometry: { type: 'LineString', coordinates: projectedTrack(selected) }, properties: {} }
        : EMPTY_COLLECTION,
    [selected],
  )

  useMapImage('air-plane', createPlaneIcon)
  useGeoJsonSource('air-track', track)
  useGeoJsonSource('air-aircraft', planes)
  useMapLayer(TRACK_LAYER)
  useMapLayer(HALO_LAYER)
  useMapLayer(PLANES_LAYER)
  useMapClick('air-planes', (feature) => onSelect(feature.properties.icao24))

  if (!selected) return null
  return (
    <MapLabel lngLat={[selected.longitude, selected.latitude]}>
      <span className="globe-label-key">{selected.callsign}</span>
      <span className="globe-label-value">{formatAltitude(selected.altitude)}</span>
    </MapLabel>
  )
}

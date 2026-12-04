import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { INITIAL_CENTER, INITIAL_ZOOM, PLANE_PATH, altitudeBand, formatAltitude, projectedTrack } from '../lib/aircraft'

const ESRI_IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_REFERENCE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function graticule(step = 15) {
  const features = []
  for (let lng = -180; lng < 180; lng += step) {
    features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: Array.from({ length: 33 }, (_, i) => [lng, -80 + i * 5]) } })
  }
  for (let lat = -75; lat <= 75; lat += step) {
    features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]) } })
  }
  return { type: 'FeatureCollection', features }
}

const MAP_STYLE = {
  version: 8,
  projection: { type: 'globe' },
  sky: {
    'sky-color': '#0b1112',
    'horizon-color': '#2c5d63',
    'fog-color': '#0b1112',
    'sky-horizon-blend': 0.7,
    'horizon-fog-blend': 0.6,
    'fog-ground-blend': 0.85,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0],
  },
  sources: {
    imagery: {
      type: 'raster',
      tiles: [ESRI_IMAGERY],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
    reference: {
      type: 'raster',
      tiles: [ESRI_REFERENCE],
      tileSize: 256,
      maxzoom: 16,
      attribution: 'Reference © Esri',
    },
    graticule: { type: 'geojson', data: graticule() },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#0b1112' } },
    {
      id: 'imagery',
      type: 'raster',
      source: 'imagery',
      paint: {
        'raster-saturation': -1,
        'raster-contrast': 0.3,
        'raster-brightness-min': 0.03,
        'raster-brightness-max': 0.42,
      },
    },
    { id: 'reference', type: 'raster', source: 'reference', paint: { 'raster-opacity': 0.55 } },
    {
      id: 'graticule',
      type: 'line',
      source: 'graticule',
      maxzoom: 6,
      paint: { 'line-color': '#9fd3d8', 'line-opacity': 0.09, 'line-width': 0.8 },
    },
  ],
}

// Draw the plane silhouette into a bitmap MapLibre can recolor (SDF).
function planeImage(size = 64) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = '#fff'
  ctx.fill(new Path2D(PLANE_PATH))
  return ctx.getImageData(0, 0, size, size)
}

function toFeatureCollection(aircraft, selectedId) {
  return {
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
  }
}

const EMPTY = { type: 'FeatureCollection', features: [] }

export default function GlobeMap({ aircraft, selected, onSelect, onBoundsChange, ref }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const labelRef = useRef(null)
  const callbacks = useRef({ onSelect, onBoundsChange })
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    callbacks.current = { onSelect, onBoundsChange }
  }, [onSelect, onBoundsChange])

  useImperativeHandle(ref, () => ({
    flyTo(item) {
      const map = mapRef.current
      if (!map || !item) return
      map.flyTo({
        center: [item.longitude, item.latitude],
        zoom: Math.max(map.getZoom(), 6),
        duration: prefersReducedMotion() ? 0 : 1800,
        essential: false,
      })
    },
  }))

  useEffect(() => {
    const reduced = prefersReducedMotion()
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: reduced ? INITIAL_CENTER : [INITIAL_CENTER[0] - 50, INITIAL_CENTER[1] + 8],
      zoom: reduced ? INITIAL_ZOOM : 1.3,
      minZoom: 1,
      maxZoom: 14,
      attributionControl: { compact: true },
    })
    mapRef.current = map

    // Keep the globe centred in the space left of the side panel on wide screens.
    const wide = window.matchMedia('(min-width: 901px)')
    const applyPadding = () => {
      const panel = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-width')) || 372
      map.setPadding({ top: 0, bottom: 0, left: 0, right: wide.matches ? panel + 20 : 0 })
    }
    applyPadding()
    wide.addEventListener('change', applyPadding)

    let timer
    const reportBounds = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => callbacks.current.onBoundsChange(map.getBounds(), map.getCenter()), 350)
    }

    map.on('load', () => {
      map.addImage('plane', planeImage(), { sdf: true, pixelRatio: 2 })
      map.addSource('track', { type: 'geojson', data: EMPTY })
      map.addSource('aircraft', { type: 'geojson', data: EMPTY })

      map.addLayer({
        id: 'track',
        type: 'line',
        source: 'track',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#6fc2c9', 'line-width': 1.6, 'line-opacity': 0.85, 'line-dasharray': [2, 2.5] },
      })
      map.addLayer({
        id: 'aircraft-halo',
        type: 'circle',
        source: 'aircraft',
        filter: ['==', ['get', 'selected'], true],
        paint: {
          'circle-radius': 17,
          'circle-color': 'rgba(111, 194, 201, 0.12)',
          'circle-stroke-color': '#6fc2c9',
          'circle-stroke-width': 1,
          'circle-stroke-opacity': 0.7,
          'circle-pitch-alignment': 'map',
        },
      })
      map.addLayer({
        id: 'aircraft',
        type: 'symbol',
        source: 'aircraft',
        layout: {
          'icon-image': 'plane',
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
      })

      map.on('click', 'aircraft', (event) => {
        const id = event.features?.[0]?.properties?.icao24
        if (id) callbacks.current.onSelect(id)
      })
      map.on('mouseenter', 'aircraft', () => { map.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', 'aircraft', () => { map.getCanvas().style.cursor = '' })
      map.on('moveend', reportBounds)

      // On narrow screens, collapse the attribution to its info button so it clears the HUD.
      if (!wide.matches) {
        containerRef.current.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      }

      setIsReady(true)
      if (reduced) {
        reportBounds()
      } else {
        map.flyTo({ center: INITIAL_CENTER, zoom: INITIAL_ZOOM, duration: 3200, curve: 1.2, essential: false })
      }
    })

    return () => {
      window.clearTimeout(timer)
      wide.removeEventListener('change', applyPadding)
      labelRef.current?.remove()
      labelRef.current = null
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!isReady) return
    mapRef.current.getSource('aircraft')?.setData(toFeatureCollection(aircraft, selected?.icao24))
  }, [isReady, aircraft, selected?.icao24])

  useEffect(() => {
    if (!isReady) return
    const map = mapRef.current
    const track = map.getSource('track')

    if (!selected) {
      track?.setData(EMPTY)
      labelRef.current?.remove()
      labelRef.current = null
      return
    }

    track?.setData(
      selected.onGround || !selected.speed
        ? EMPTY
        : { type: 'Feature', geometry: { type: 'LineString', coordinates: projectedTrack(selected) }, properties: {} },
    )

    if (!labelRef.current) {
      const element = document.createElement('div')
      element.className = 'globe-label'
      labelRef.current = new maplibregl.Marker({ element, anchor: 'left', offset: [22, 0] })
    }
    const element = labelRef.current.getElement()
    element.replaceChildren()
    const callsign = document.createElement('span')
    callsign.className = 'globe-label-callsign'
    callsign.textContent = selected.callsign
    const altitude = document.createElement('span')
    altitude.className = 'globe-label-value'
    altitude.textContent = formatAltitude(selected.altitude)
    element.append(callsign, altitude)
    labelRef.current.setLngLat([selected.longitude, selected.latitude]).addTo(map)
  }, [isReady, selected])

  return <div ref={containerRef} className="globe" role="region" aria-label="Globe showing live aircraft positions" />
}

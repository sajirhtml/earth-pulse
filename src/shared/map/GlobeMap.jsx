import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { prefersReducedMotion } from './mapContext'
import { drawSpace } from './space'

const INITIAL_CENTER = [90.4125, 23.8103] // [lng, lat], Dhaka
const INITIAL_ZOOM = 6.2
// The fly-in lands with Bangladesh filling the view: [[west, south], [east, north]].
const BANGLADESH_BOUNDS = [[88.0, 20.6], [92.7, 26.65]]

const ESRI_IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_REFERENCE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'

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

/**
 * The base globe: imagery, atmosphere and camera, with space behind it. It draws no data itself.
 * Layers draw on it through useMap() once onReady has handed the map over.
 */
export default function GlobeMap({ onReady, onViewportChange }) {
  const containerRef = useRef(null)
  const spaceRef = useRef(null)
  const callbacks = useRef({ onReady, onViewportChange })

  useEffect(() => {
    callbacks.current = { onReady, onViewportChange }
  }, [onReady, onViewportChange])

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

    // Keep the globe centred in the space left of the side panel on wide screens.
    const wide = window.matchMedia('(min-width: 901px)')
    const applyPadding = () => {
      const panel = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-width')) || 372
      map.setPadding({ top: 0, bottom: 0, left: 0, right: wide.matches ? panel + 20 : 0 })
    }
    applyPadding()
    wide.addEventListener('change', applyPadding)
    drawSpace(spaceRef.current, map)

    let timer
    const reportViewport = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(
        () => callbacks.current.onViewportChange({ bounds: map.getBounds(), center: map.getCenter() }),
        350,
      )
    }

    map.on('load', () => {
      map.on('moveend', reportViewport)

      // On narrow screens, collapse the attribution to its info button so it clears the HUD.
      if (!wide.matches) {
        containerRef.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      }

      callbacks.current.onReady(map)

      // Fit Bangladesh to whatever space is left beside the side panel.
      const landing = map.cameraForBounds(BANGLADESH_BOUNDS, { padding: 40 }) ?? { center: INITIAL_CENTER, zoom: INITIAL_ZOOM }
      if (reduced) {
        map.jumpTo(landing)
        reportViewport()
      } else {
        map.flyTo({ ...landing, bearing: 0, pitch: 0, duration: 4200, curve: 1.3, essential: false })
      }
    })

    return () => {
      window.clearTimeout(timer)
      wide.removeEventListener('change', applyPadding)
      callbacks.current.onReady(null)
      map.remove()
    }
  }, [])

  return (
    <>
      <canvas ref={spaceRef} className="space" aria-hidden="true" />
      <div ref={containerRef} className="globe" role="region" aria-label="Globe with live data layers" />
    </>
  )
}

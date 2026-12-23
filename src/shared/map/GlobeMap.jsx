import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { WIDE, prefersReducedMotion, restingPadding } from './mapContext'
import { createOrbit } from './orbit'
import { drawSpace } from './space'

const INITIAL_CENTER = [90.4125, 23.8103] // [lng, lat], Dhaka
const INITIAL_ZOOM = 6.2
// The opening lands with Bangladesh filling the view: [[west, south], [east, north]].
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

const IMAGERY_PAINT = {
  'raster-saturation': -1,
  'raster-contrast': 0.3,
  'raster-brightness-min': 0.03,
  'raster-brightness-max': 0.42,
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
    // The same pictures, but only the coarse ones: a handful cover the whole Earth. From far away
    // they lie under the sharp ones, so a fast flight shows a blurry globe instead of one with holes.
    far: { type: 'raster', tiles: [ESRI_IMAGERY], tileSize: 256, maxzoom: 2 },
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
    { id: 'far', type: 'raster', source: 'far', maxzoom: 6, paint: IMAGERY_PAINT },
    { id: 'imagery', type: 'raster', source: 'imagery', paint: IMAGERY_PAINT },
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

const viewOf = (map) => ({ bounds: map.getBounds(), center: map.getCenter() })

function isOffCentre(map) {
  const [now, resting] = [map.getPadding(), restingPadding()]
  return Math.abs(now.top - resting.top) + Math.abs(now.right - resting.right) > 1
}

/**
 * The base globe: imagery, atmosphere and camera, with space behind it. It draws no data itself.
 * Layers draw on it through useMap() once onReady has handed the map over. `inOrbit` moves it away
 * behind an open page, and what it shows from there isn't reported. onArrive runs when the opening
 * is close enough to Earth to show the cards.
 */
export default function GlobeMap({ inOrbit, onReady, onArrive, onViewportChange }) {
  const containerRef = useRef(null)
  const spaceRef = useRef(null)
  const [orbit, setOrbit] = useState(null)
  const callbacks = useRef({ onReady, onArrive, onViewportChange })

  useEffect(() => {
    callbacks.current = { onReady, onArrive, onViewportChange }
  }, [onReady, onArrive, onViewportChange])

  useEffect(() => {
    if (inOrbit) orbit?.lift()
    else orbit?.land()
  }, [orbit, inOrbit])

  useEffect(() => {
    const reduced = prefersReducedMotion()
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: reduced ? INITIAL_CENTER : [INITIAL_CENTER[0] - 50, INITIAL_CENTER[1] + 8],
      zoom: reduced ? INITIAL_ZOOM : 1.3,
      minZoom: 1,
      maxZoom: 14,
      // Icons appear at once. To fade them in, the map would draw 18 more frames after every change,
      // each time blurring the glass over it again, and moving things change all the time.
      fadeDuration: 0,
      attributionControl: { compact: true },
    })
    drawSpace(spaceRef.current, map)

    const wide = window.matchMedia(WIDE)
    let newOrbit = null // until the map has loaded
    let timer
    const settle = () => {
      if (!newOrbit || newOrbit.isUp() || map.isMoving() || map.dragPan.isActive()) return
      // The side panel covers a part of the globe, and the middle of the view belongs in the rest.
      // A flight that was cut short, or a window that got wider or narrower, leaves it elsewhere.
      if (isOffCentre(map)) map.easeTo({ padding: restingPadding(), duration: 500 })
      else callbacks.current.onViewportChange(viewOf(map))
    }
    const settleSoon = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(settle, 350)
    }
    map.on('moveend', settleSoon)
    wide.addEventListener('change', settleSoon)

    map.on('load', () => {
      // On narrow screens, collapse the attribution to its info button so it clears the HUD.
      if (!wide.matches) {
        containerRef.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      }

      // Fit Bangladesh to whatever space is left beside the side panel. The layers hear about it
      // right away, so their data is there before we land. To see what will be in view we jump
      // there and back, and nothing is drawn in between.
      const start = { center: map.getCenter(), zoom: map.getZoom(), padding: map.getPadding() }
      map.setPadding(restingPadding())
      const fitted = map.cameraForBounds(BANGLADESH_BOUNDS, { padding: 40 }) ?? { center: INITIAL_CENTER, zoom: INITIAL_ZOOM }
      const landing = { ...fitted, bearing: 0, pitch: 0 }
      map.jumpTo(landing)
      callbacks.current.onViewportChange(viewOf(map))
      map.jumpTo(start)

      callbacks.current.onReady(map)
      newOrbit = createOrbit(map, landing, () => callbacks.current.onArrive())
      setOrbit(newOrbit)
    })

    return () => {
      window.clearTimeout(timer)
      wide.removeEventListener('change', settleSoon)
      setOrbit(null)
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

// Helpers for drawing on the shared globe from inside a layer component.
// Everything added with these hooks is removed again when the layer is turned off.
import { useEffect, useRef } from 'react'
import { outlineDistances } from './distances.js'
import { useMap } from './mapContext.js'

export const EMPTY_COLLECTION = { type: 'FeatureCollection', features: [] }
const featureClickSuppressions = new WeakMap()

export function suppressMapFeatureClicks(map) {
  featureClickSuppressions.set(map, (featureClickSuppressions.get(map) ?? 0) + 1)
  let active = true
  return () => {
    if (!active) return
    active = false
    const count = featureClickSuppressions.get(map) ?? 0
    if (count <= 1) featureClickSuppressions.delete(map)
    else featureClickSuppressions.set(map, count - 1)
  }
}

export const areMapFeatureClicksSuppressed = (map) => featureClickSuppressions.has(map)

// The map may already be torn down when a layer unmounts (e.g. on page close).
function quietly(fn) {
  try {
    fn()
  } catch {
    // map already removed
  }
}

/**
 * Add a GeoJSON source and keep its data in sync.
 * Prefix ids with your module name ('ships', 'land-traffic') so they never clash.
 * `options` is for anything else MapLibre lets you set on the source, such as { lineMetrics: true }.
 * It's read once.
 */
export function useGeoJsonSource(id, data, options) {
  const map = useMap()
  const optionsRef = useRef(options)

  useEffect(() => {
    map.addSource(id, { ...optionsRef.current, type: 'geojson', data: EMPTY_COLLECTION })
    return () =>
      quietly(() => {
        for (const layer of map.getStyle().layers) {
          if (layer.source === id) map.removeLayer(layer.id)
        }
        if (map.getSource(id)) map.removeSource(id)
      })
  }, [map, id])

  useEffect(() => {
    map.getSource(id)?.setData(data ?? EMPTY_COLLECTION)
  }, [map, id, data])
}

/**
 * Add a MapLibre style layer (https://maplibre.org/maplibre-style-spec/layers/).
 * Call it after the useGeoJsonSource it draws from. The spec is read once; to change
 * colours per feature, use data-driven expressions like ['get', 'color'].
 */
export function useMapLayer(spec) {
  const map = useMap()
  const specRef = useRef(spec)
  const { id } = spec

  useEffect(() => {
    map.addLayer(specRef.current)
    return () => quietly(() => map.getLayer(id) && map.removeLayer(id))
  }, [map, id])
}

/**
 * Run `handler(feature, event)` when a feature in `layerId` is clicked, and show a pointer on hover.
 * Call it after the useMapLayer for that layer.
 */
export function useMapClick(layerId, handler) {
  const map = useMap()
  const handlerRef = useRef(handler)

  useEffect(() => {
    handlerRef.current = handler
  })

  useEffect(() => {
    const onClick = (event) => {
      const feature = event.features?.[0]
      if (feature && !areMapFeatureClicksSuppressed(map)) handlerRef.current(feature, event)
    }
    const onEnter = () => { map.getCanvas().style.cursor = 'pointer' }
    const onLeave = () => { map.getCanvas().style.cursor = '' }
    map.on('click', layerId, onClick)
    map.on('mouseenter', layerId, onEnter)
    map.on('mouseleave', layerId, onLeave)
    return () => {
      map.off('click', layerId, onClick)
      map.off('mouseenter', layerId, onEnter)
      map.off('mouseleave', layerId, onLeave)
    }
  }, [map, layerId])
}

/**
 * Register an icon for symbol layers ('icon-image': id). Call it before the layer that uses it.
 * Pair with sdfIcon() to get an icon you can tint with 'icon-color'.
 */
export function useMapImage(id, createImage, options = { sdf: true, pixelRatio: 2 }) {
  const map = useMap()
  const argsRef = useRef({ createImage, options })

  useEffect(() => {
    const { createImage: create, options: opts } = argsRef.current
    if (!map.hasImage(id)) map.addImage(id, create(), opts)
    return () => quietly(() => map.hasImage(id) && map.removeImage(id))
  }, [map, id])
}

/**
 * Turn an SVG path (in a 24×24 viewBox, pointing north) into an icon that can be tinted, with
 * smooth edges at any size and angle. For that MapLibre wants a "signed distance field": not a
 * picture of the shape, but how far every pixel is from its outline.
 * Use with useMapImage, then set 'icon-color' and 'icon-rotate' in the layer.
 */
export function sdfIcon(path, size = 64) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = '#fff'
  ctx.fill(new Path2D(path), 'evenodd')

  const image = ctx.getImageData(0, 0, size, size)
  const alpha = (index) => index * 4 + 3 // the numbers are red, green, blue, alpha, red, green...
  const cover = Array.from({ length: size * size }, (_, index) => image.data[alpha(index)] / 255)
  outlineDistances(cover, size, 12).forEach((distance, index) => {
    // MapLibre looks for the outline where alpha is 3/4, and expects alpha to change by 1/8 per
    // pixel on the map, which is two pixels here (pixelRatio, above).
    image.data[alpha(index)] = 255 * (3 / 4 + distance / 16)
  })
  return image
}

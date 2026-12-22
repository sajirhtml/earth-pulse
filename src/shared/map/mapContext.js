import { createContext, useContext } from 'react'

export const MapContext = createContext(null)
export const ViewportContext = createContext(null)

/** The MapLibre map. Only available inside a layer, and only once the map has loaded. */
export function useMap() {
  const map = useContext(MapContext)
  if (!map) throw new Error('useMap() must be used inside a layer component')
  return map
}

/**
 * What the user is looking at: { bounds, center }, updated 350ms after the map stops moving.
 * `bounds` is a MapLibre LngLatBounds (getSouth/getWest/getNorth/getEast). `center` is { lng, lat }.
 * Null until the first move finishes.
 */
export function useViewport() {
  return useContext(ViewportContext)
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Screens where the side panel lies over the globe. On others the cards are underneath it. */
export const WIDE = '(min-width: 901px)'

/** The part of the map that the side panel covers. The camera looks at the middle of the rest. */
export function restingPadding() {
  const panel = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-width'))
  return { top: 0, right: window.matchMedia(WIDE).matches ? panel + 20 : 0, bottom: 0, left: 0 }
}

/** Fly the camera to [lng, lat], zooming in to at least `minZoom`. */
export function flyTo(map, lngLat, minZoom = 6) {
  map.flyTo({
    center: lngLat,
    zoom: Math.max(map.getZoom(), minZoom),
    padding: restingPadding(), // this may interrupt a flight that was still changing it
    duration: prefersReducedMotion() ? 0 : 1800,
    essential: false,
  })
}

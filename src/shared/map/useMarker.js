import { useEffect, useState } from 'react'
import maplibregl from 'maplibre-gl'
import { useMap } from './mapContext'

/**
 * An element pinned to a point on the globe. It stays the same one while the point moves, so
 * animations inside it keep going. Returns the element; fill it with createPortal(…, element).
 * `className` and `options` (MapLibre's MarkerOptions) are read once.
 */
export default function useMarker([lng, lat], className, options) {
  const map = useMap()
  const [marker] = useState(() => {
    const element = document.createElement('div')
    element.className = className
    // Without subpixelPositioning it would jump from pixel to pixel while a plane glides.
    return new maplibregl.Marker({ element, subpixelPositioning: true, opacityWhenCovered: '0', ...options })
  })

  // In this order: MapLibre needs to know where a marker is before it goes on the map.
  useEffect(() => {
    marker.setLngLat([lng, lat])
  }, [marker, lng, lat])
  useEffect(() => {
    marker.addTo(map)
    return () => marker.remove()
  }, [marker, map])

  return marker.getElement()
}

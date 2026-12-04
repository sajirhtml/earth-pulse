import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import maplibregl from 'maplibre-gl'
import { useMap } from './mapContext'

/**
 * A pill pinned to a point on the globe, e.g. the selected aircraft's callsign.
 * Children are normal React content. Use .globe-label-key / .globe-label-value spans for the standard look.
 */
export default function MapLabel({ lngLat, children, anchor = 'left', offsetX = 22, offsetY = 0 }) {
  const map = useMap()
  const [element] = useState(() => {
    const div = document.createElement('div')
    div.className = 'globe-label'
    return div
  })
  const [lng, lat] = lngLat

  useEffect(() => {
    const marker = new maplibregl.Marker({ element, anchor, offset: [offsetX, offsetY] })
      .setLngLat([lng, lat])
      .addTo(map)
    return () => marker.remove()
  }, [map, element, anchor, offsetX, offsetY, lng, lat])

  return createPortal(children, element)
}

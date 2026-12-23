import { createPortal } from 'react-dom'
import useMarker from './useMarker'

/**
 * A pill pinned to a point on the globe, e.g. the selected aircraft's callsign.
 * Children are normal React content. Use .globe-label-key / .globe-label-value spans for the standard look.
 * It opens when it appears. Give it a `key` with the id of what's selected to open it again for the next one.
 */
export default function MapLabel({ lngLat, children, anchor = 'left', offsetX = 22, offsetY = 0 }) {
  const element = useMarker(lngLat, 'globe-label', { anchor, offset: [offsetX, offsetY] })
  return createPortal(children, element)
}

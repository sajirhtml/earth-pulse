import { createPortal } from 'react-dom'
import useMarker from './useMarker'

/**
 * Four brackets around the selected thing on the globe. They snap onto it with one ping.
 * Give it a `key` with the id of what's selected, so it locks on again for the next one.
 */
export default function TargetLock({ lngLat }) {
  const element = useMarker(lngLat, 'target-lock')
  return createPortal(
    <>
      <i className="lock-ping" />
      <i className="lock-brackets" />
    </>,
    element,
  )
}

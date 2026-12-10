import { createPortal } from 'react-dom'
import { useMap } from '../../../shared/map/mapContext'

/** "Following BBC412 · Stop", floating at the top of the globe. */
export default function FollowBanner({ callsign, onStop }) {
  const map = useMap()
  return createPortal(
    <div className="follow-banner glass">
      <span>Following <strong>{callsign}</strong></span>
      <button type="button" className="ghost-button" onClick={onStop}>Stop</button>
    </div>,
    map.getContainer(),
  )
}

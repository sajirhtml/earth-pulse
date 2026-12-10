import { createPortal } from 'react-dom'
import { useMap } from '../../../shared/map/mapContext'
import { entryTitle } from '../watchlist'

/**
 * "Dad's flight is active", floating at the top of the globe. `onShow` is left out
 * until we know where the aircraft is. `lower` makes room for the following banner.
 */
export default function NotificationPopup({ notification, lower, onShow, onDismiss }) {
  const map = useMap()
  return createPortal(
    <div className={lower ? 'notify-popup glass is-lower' : 'notify-popup glass'} role="status">
      <span><strong>{entryTitle(notification)}</strong> is active</span>
      {onShow && <button type="button" className="ghost-button" onClick={onShow}>Show</button>}
      <button type="button" className="notify-dismiss" aria-label="Dismiss" onClick={onDismiss}>✕</button>
    </div>,
    map.getContainer(),
  )
}

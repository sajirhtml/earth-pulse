import { leadsSomewhere, popupFor } from './notifications'
import { useNotifications } from './notificationsContext'
import './notifications.css'

/** The newest message, floating at the top of the globe until it's opened, dismissed or old. */
export default function NotificationPopup({ onOpen }) {
  const { list, at, markRead } = useNotifications()
  const item = popupFor(list, at)

  return (
    // Always on the page, because screen readers only announce changes inside it.
    <div className="notify-popup-area" role="status">
      {item && (
        <div className="notify-popup glass">
          <span>
            <strong>{item.title}</strong>
            {item.body && <small>{item.body}</small>}
          </span>
          {leadsSomewhere(item) && (
            <button type="button" className="ghost-button" onClick={() => onOpen(item)}>Show</button>
          )}
          <button type="button" className="icon-button" aria-label="Dismiss" onClick={() => markRead([item.id])}>✕</button>
        </div>
      )}
    </div>
  )
}

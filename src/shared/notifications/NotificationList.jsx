import { whenLabel } from '../time'
import { leadsSomewhere } from './notifications'
import { useNotifications } from './notificationsContext'
import './notifications.css'

/** The messages, newest first. Pressing one runs `onOpen` with it. */
export default function NotificationList({ onOpen }) {
  const { loaded, error, list, at } = useNotifications()

  if (error && !list.length) return <p className="card-note">{error}</p>
  if (!loaded) return <p className="card-note">Loading…</p>
  if (!list.length) {
    return <p className="card-note">Nothing yet. This is where you’ll hear about it when, for example, a plane on your watchlist becomes active.</p>
  }
  return (
    <ul className="notify-list">
      {list.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className={item.read ? 'notify-item' : 'notify-item is-unread'}
            onClick={() => onOpen(item)}
            // One that leads nowhere is only marked as read, so the bell's menu stays open.
            data-stay-open={leadsSomewhere(item) ? undefined : ''}
          >
            <span>
              <strong>{item.title}</strong>
              <small>{item.read ? '' : 'New. '}{item.body}</small>
            </span>
            <time dateTime={item.at}>{whenLabel(item.at, at)}</time>
          </button>
        </li>
      ))}
    </ul>
  )
}

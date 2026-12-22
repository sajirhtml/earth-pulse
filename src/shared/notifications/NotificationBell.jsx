import Menu from '../ui/Menu'
import NotificationList from './NotificationList'
import { useNotifications } from './notificationsContext'
import './notifications.css'

/** Top bar: a bell with the number of new messages, opening the list. Only when logged in. */
export default function NotificationBell({ onOpen }) {
  const { loggedIn, unread, markRead } = useNotifications()
  if (!loggedIn) return null

  const button = (
    <>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7ZM10 20a2 2 0 0 0 4 0" />
      </svg>
      {unread.length > 0 && <span className="bell-count">{unread.length}</span>}
    </>
  )
  return (
    <Menu
      label={unread.length ? `Notifications, ${unread.length} new` : 'Notifications'}
      className="bell-button"
      button={button}
    >
      <div className="bell-panel">
        <div className="bell-header">
          <h2 className="card-title">Notifications</h2>
          {unread.length > 0 && (
            <button type="button" className="link-button" data-stay-open="" onClick={() => markRead(unread)}>
              Mark all read
            </button>
          )}
        </div>
        <NotificationList onOpen={onOpen} />
      </div>
    </Menu>
  )
}

import { whenLabel } from '../notifications'
import { entryTitle } from '../watchlist'

/** The list of "… is active" messages. Pressing one marks it read and shows the aircraft. */
export default function NotificationsCard({ notifications, onOpen }) {
  const { loaded, error, list, at, markRead } = notifications
  const unread = list.filter((item) => !item.read).map((item) => item.id)

  let note = ''
  if (error) note = error
  else if (!loaded) note = 'Loading your notifications…'
  else if (!list.length) note = 'You’ll be told here when a plane on your watchlist becomes active.'

  return (
    <article className="card">
      <div className="notify-header">
        <h2 className="card-title">Notifications</h2>
        {unread.length > 0 && <span className="chip">{unread.length} new</span>}
      </div>
      {note && <p className="card-note">{note}</p>}
      {list.length > 0 && (
        <ul className="notify-list">
          {list.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={item.read ? 'notify-item' : 'notify-item is-unread'}
                onClick={() => onOpen(item)}
              >
                <span>
                  <strong>{entryTitle(item)}</strong> is active
                  <small>{item.read ? '' : 'New · '}{item.onGround ? 'On the ground' : 'In the air'}</small>
                </span>
                <time dateTime={item.at}>{whenLabel(Date.parse(item.at), at)}</time>
              </button>
            </li>
          ))}
        </ul>
      )}
      {unread.length > 0 && (
        <button type="button" className="watch-action notify-read-all" onClick={() => markRead(unread)}>
          Mark all read
        </button>
      )}
    </article>
  )
}

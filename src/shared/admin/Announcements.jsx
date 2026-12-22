import { useRef, useState } from 'react'
import useLiveData from '../live/useLiveData'
import { whenLabel } from '../time'
import ConfirmDialog from '../ui/ConfirmDialog'
import { useNotice } from '../ui/noticeContext'
import { deleteAnnouncement, fetchAnnouncements, sendAnnouncement } from './adminApi'

function NewAnnouncement({ onSent }) {
  const notice = useNotice()
  const form = useRef(null)
  const [draft, setDraft] = useState(null) // what it is asking about: "Send this to everyone?"

  const ask = (event) => {
    event.preventDefault()
    setDraft(Object.fromEntries(new FormData(event.currentTarget)))
  }
  const send = async () => {
    const { sentTo } = await sendAnnouncement(draft)
    form.current.reset()
    setDraft(null)
    onSent()
    notice(`Sent to ${sentTo} ${sentTo === 1 ? 'person' : 'people'}`)
  }

  return (
    <article className="card">
      <h3 className="card-title">New announcement</h3>
      <form ref={form} className="form" onSubmit={ask}>
        <label>
          Title
          <input name="title" maxLength={120} required />
        </label>
        <label>
          Message
          <textarea name="body" rows={5} maxLength={1000} />
        </label>
        <p className="form-hint">Everyone with an account gets it under their bell, except people who are suspended.</p>
        <button type="submit" className="ghost-button">Send to everyone</button>
      </form>
      {draft && (
        <ConfirmDialog title="Send this to everyone?" confirm="Send to everyone" action={send} onClose={() => setDraft(null)}>
          <div className="row announcement-draft">
            <strong>{draft.title}</strong>
            {draft.body && <p className="row-text">{draft.body}</p>}
          </div>
        </ConfirmDialog>
      )}
    </article>
  )
}

/** A message to everyone, and the ones sent before. */
export default function Announcements() {
  const notice = useNotice()
  const { data, at, error, reload } = useLiveData(fetchAnnouncements, 'announcements')
  const [deleting, setDeleting] = useState(null)

  const remove = async () => {
    await deleteAnnouncement(deleting.id)
    setDeleting(null)
    reload()
    notice('The announcement is deleted')
  }

  return (
    <div className="page-columns">
      <NewAnnouncement onSent={reload} />
      <article className="card">
        <h3 className="card-title">Sent</h3>
        {error && <p className="form-error" role="alert">{error}</p>}
        {!data && !error && <p className="card-note">Loading…</p>}
        {data?.length === 0 && <p className="card-note">Nothing yet. What you send is listed here, and you can take it back.</p>}
        <ul className="row-list">
          {data?.map((item) => (
            <li key={item.id} className="row">
              <div className="row-head">
                <strong>{item.title}</strong>
                <time dateTime={item.createdAt}>{whenLabel(item.createdAt, at)}</time>
              </div>
              {item.body && <p className="row-text">{item.body}</p>}
              {item.sentBy && <p className="row-note">From {item.sentBy}</p>}
              <button type="button" className="ghost-button is-danger" aria-label={`Delete ${item.title}`} onClick={() => setDeleting(item)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </article>
      {deleting && (
        <ConfirmDialog title="Delete this announcement?" confirm="Delete" danger action={remove} onClose={() => setDeleting(null)}>
          <p className="card-note">“{deleting.title}” also disappears from everyone’s notifications.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

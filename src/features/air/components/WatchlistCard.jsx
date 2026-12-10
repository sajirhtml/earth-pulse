import { useState } from 'react'
import { entryTitle, watchStatus } from '../watchlist'

function Entry({ entry, aircraft, checked, onShow, onHistory, onEdit, onDelete }) {
  const status = watchStatus(aircraft, checked)
  const title = entryTitle(entry)
  // The live callsign if it's flying; otherwise what it was when saved.
  const identity = [aircraft?.callsign ?? entry.callsign, entry.registration || entry.icao24]
    .filter((value, index, all) => value && value !== title && all.indexOf(value) === index)
    .join(' · ')

  return (
    <li className="watch-entry">
      <button
        type="button"
        className="watch-show"
        disabled={!aircraft}
        title={aircraft ? 'Show on the globe' : undefined}
        onClick={() => onShow(aircraft)}
      >
        <strong>{title}</strong>
        <span className="dot-tag" style={{ '--dot-color': status.color }}>{status.label}</span>
        {identity && <small>{identity}</small>}
      </button>
      {entry.notes && <p className="watch-notes">{entry.notes}</p>}
      <div className="watch-footer">
        <div className="chip-row">
          {entry.tags.map((tag) => <span key={tag} className="chip">{tag}</span>)}
        </div>
        <button type="button" className="watch-action" aria-label={`History of ${title}`} onClick={() => onHistory(entry)}>
          History
        </button>
        <button type="button" className="watch-action" aria-label={`Edit ${title}`} onClick={() => onEdit(entry)}>
          Edit
        </button>
        <button type="button" className="watch-action" aria-label={`Delete ${title}`} onClick={() => onDelete(entry)}>
          Delete
        </button>
      </div>
    </li>
  )
}

export default function WatchlistCard({ watchlist, onShow, onHistory, onEdit }) {
  const { loggedIn, loaded, error, entries, aircraft, checked, liveFailed, remove } = watchlist
  const [deleteError, setDeleteError] = useState('')

  const confirmDelete = (entry) => {
    if (!window.confirm(`Delete ${entryTitle(entry)} from your watchlist?`)) return
    setDeleteError('')
    remove(entry.id).catch((problem) => setDeleteError(problem.message))
  }

  let note = ''
  if (!loggedIn) note = 'Log in to save aircraft and see when they are flying.'
  else if (!loaded) note = 'Loading your watchlist…'
  else if (error) note = error
  else if (!entries.length) note = 'Nothing saved yet. Select an aircraft and press Save to watchlist.'
  else if (liveFailed) note = 'The live feed is not answering, so these statuses may be out of date.'

  return (
    <article className="card">
      <h2 className="card-title">Watchlist</h2>
      {note && <p className="card-note">{note}</p>}
      {deleteError && <p className="card-note watch-error" role="alert">{deleteError}</p>}
      {entries.length > 0 && (
        <ul className="watch-list">
          {entries.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              aircraft={aircraft.find((item) => item.icao24 === entry.icao24)}
              checked={checked}
              onShow={onShow}
              onHistory={onHistory}
              onEdit={onEdit}
              onDelete={confirmDelete}
            />
          ))}
        </ul>
      )}
    </article>
  )
}

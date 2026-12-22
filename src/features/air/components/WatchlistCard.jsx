import { useState } from 'react'
import { entryTitle } from '../watchlist'
import WatchedButton from './WatchedButton'

function Entry({ entry, aircraft, checked, onShow, onHistory, onEdit, onDelete }) {
  const title = entryTitle(entry)
  return (
    <li className="watch-entry">
      <WatchedButton
        entry={entry}
        aircraft={aircraft}
        checked={checked}
        hint="Show on the globe"
        onPress={() => onShow(aircraft)}
      />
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

import { useEffect, useState } from 'react'
import { call } from '../../shared/api'
import { useAuth } from '../../shared/auth/authContext'

export default function WaterWatchlist({ selected, onShowVessel }) {
  const { ready, user, openLogin } = useAuth()
  const userId = user?.id ?? null
  return (
    <WaterWatchlistContent
      key={userId ?? 'visitor'}
      ready={ready}
      userId={userId}
      openLogin={openLogin}
      selected={selected}
      onShowVessel={onShowVessel}
    />
  )
}

function WaterWatchlistContent({ ready, userId, openLogin, selected, onShowVessel }) {
  const [list, setList] = useState({ entries: [], loaded: false, error: '' })
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const selectedProperties = selected?.properties ?? {}
  const selectedMmsi = /^\d{9}$/.test(String(selectedProperties.mmsi ?? ''))
    ? String(selectedProperties.mmsi)
    : null
  const selectedEntry = list.entries.find((entry) => entry.mmsi === selectedMmsi)

  useEffect(() => {
    if (!ready || userId == null) return undefined
    let active = true
    call('GET', '/api/water/watchlist')
      .then(({ entries }) => active && setList({ entries, loaded: true, error: '' }))
      .catch((error) => active && setList({ entries: [], loaded: false, error: error.message }))
    return () => { active = false }
  }, [ready, userId])

  function edit(entry) {
    setList((current) => ({ ...current, error: '' }))
    setDraft({ id: entry.id, mmsi: entry.mmsi, name: entry.name, notes: entry.notes })
  }

  async function save(event) {
    event.preventDefault()
    if (!draft) return
    setSaving(true)
    setList((current) => ({ ...current, error: '' }))
    try {
      const body = { name: draft.name, notes: draft.notes }
      const { entry } = draft.id
        ? await call('PUT', `/api/water/watchlist/${draft.id}`, body)
        : await call('POST', '/api/water/watchlist', { ...body, mmsi: draft.mmsi })
      setList((current) => ({
        ...current,
        entries: draft.id
          ? current.entries.map((item) => item.id === entry.id ? entry : item)
          : [entry, ...current.entries],
        error: '',
      }))
      setDraft(null)
    } catch (error) {
      setList((current) => ({ ...current, error: error.message }))
    } finally {
      setSaving(false)
    }
  }

  async function remove(entry) {
    if (!window.confirm(`Remove ${entry.name || `MMSI ${entry.mmsi}`} from your watchlist?`)) return
    setDeletingId(entry.id)
    setList((current) => ({ ...current, error: '' }))
    try {
      await call('DELETE', `/api/water/watchlist/${entry.id}`)
      setList((current) => ({ ...current, entries: current.entries.filter((item) => item.id !== entry.id) }))
    } catch (error) {
      setList((current) => ({ ...current, error: error.message }))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <article className="card water-watchlist-card">
      <header className="details-header">
        <div>
          <h2 className="card-title">Vessel watchlist</h2>
          <p className="details-subtitle">Save vessels and private notes for later</p>
        </div>
      </header>

      {!ready
        ? <p className="card-note">Checking your account…</p>
        : userId == null
          ? (
            <div className="water-zone-login">
              <p className="card-note">Log in to keep a vessel watchlist.</p>
              <button type="button" className="ghost-button" onClick={openLogin}>Log in</button>
            </div>
          )
          : (
            <>
              {!list.loaded
                ? <p className={list.error ? 'water-inline-error' : 'card-note'} role={list.error ? 'alert' : undefined}>
                  {list.error || 'Loading your watchlist…'}
                </p>
                : list.error
                  ? <p className="water-inline-error" role="alert">{list.error}</p>
                  : list.entries.length === 0 && <p className="card-note">No saved vessels yet. Select a vessel to add it.</p>}

              {selectedMmsi && list.loaded && (
                <button
                  type="button"
                  className="ghost-button water-watch-current"
                  disabled={!selectedEntry && list.entries.length >= 100}
                  onClick={() => edit(selectedEntry ?? {
                    mmsi: selectedMmsi,
                    name: typeof selectedProperties.name === 'string' ? selectedProperties.name : '',
                    notes: '',
                  })}
                >
                  {selectedEntry ? 'Edit saved vessel' : 'Save selected vessel'}
                </button>
              )}
              {list.loaded && list.entries.length >= 100 && (
                <p className="card-note">Watchlist limit reached (100 vessels). Remove one to add another.</p>
              )}

              {draft && (
                <form className="water-watch-form" onSubmit={save}>
                  <label>
                    Vessel name
                    <input
                      value={draft.name}
                      maxLength={100}
                      onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                    />
                  </label>
                  <label>
                    MMSI
                    <input value={draft.mmsi} readOnly aria-readonly="true" />
                  </label>
                  <label>
                    Private notes
                    <textarea
                      value={draft.notes}
                      maxLength={1000}
                      rows={3}
                      onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
                    />
                  </label>
                  <div className="water-zone-actions">
                    <button type="button" className="ghost-button" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
                    <button type="submit" className="ghost-button" disabled={saving}>{saving ? 'Saving…' : 'Save vessel'}</button>
                  </div>
                </form>
              )}

              {list.entries.length > 0 && (
                <ul className="row-list water-watchlist">
                  {list.entries.map((entry) => (
                    <li className="row water-watch-entry" key={entry.id}>
                      <span>
                        <strong>{entry.name || 'Unknown vessel'}</strong>
                        <small>MMSI {entry.mmsi}</small>
                        {entry.notes && <small className="water-watch-note">{entry.notes}</small>}
                      </span>
                      <div className="water-zone-actions">
                        <button type="button" className="ghost-button" onClick={() => onShowVessel(entry.mmsi)}>Show</button>
                        <button type="button" className="ghost-button" onClick={() => edit(entry)}>Edit</button>
                        <button
                          type="button"
                          className="ghost-button is-danger"
                          disabled={deletingId === entry.id}
                          onClick={() => remove(entry)}
                        >
                          {deletingId === entry.id ? 'Removing…' : 'Remove'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
    </article>
  )
}

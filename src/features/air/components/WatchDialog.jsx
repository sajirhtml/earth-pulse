import { useEffect, useRef, useState } from 'react'
import { parseTags } from '../watchlist'

/**
 * Pop-up for saving an aircraft or editing a saved one.
 * `values` is { nickname, notes, tags }; `onSave` gets the same shape back.
 */
export default function WatchDialog({ heading, subject, values, onSave, onClose }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef(null)

  useEffect(() => {
    dialog.current.showModal()
  }, [])

  async function submit(event) {
    event.preventDefault()
    const form = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      await onSave({ nickname: form.nickname, notes: form.notes, tags: parseTags(form.tags) })
      onClose()
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="watch-dialog" onClose={onClose} aria-labelledby="watch-dialog-title">
      <div className="card">
        <h2 id="watch-dialog-title" className="details-title">{heading}</h2>
        <p className="details-subtitle">{subject}</p>
        <form className="watch-form" onSubmit={submit}>
          <label>
            Nickname
            <input name="nickname" maxLength={60} defaultValue={values.nickname} autoComplete="off" />
          </label>
          <label>
            Notes
            <textarea name="notes" maxLength={1000} rows={3} defaultValue={values.notes} />
          </label>
          <label>
            Tags, separated by commas
            <input name="tags" defaultValue={values.tags.join(', ')} placeholder="family, cargo" autoComplete="off" />
          </label>
          {error && <p className="watch-error" role="alert">{error}</p>}
          <div className="watch-form-actions">
            <button type="button" className="ghost-button" onClick={() => dialog.current.close()}>Cancel</button>
            <button type="submit" className="ghost-button follow-button" disabled={busy}>Save</button>
          </div>
        </form>
      </div>
    </dialog>
  )
}

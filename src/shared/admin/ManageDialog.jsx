import { useState } from 'react'
import Dialog from '../ui/Dialog'
import { useNotice } from '../ui/noticeContext'
import useSubmit from '../ui/useSubmit'
import { whenLabel } from '../time'
import { actionsFor } from './actions'

// Shown once: the server only keeps a hash of it.
function TemporaryPassword({ password, until, now }) {
  const [copied, setCopied] = useState(false)
  // If the browser refuses, the password can still be selected with one click.
  const copy = () => navigator.clipboard.writeText(password).then(() => setCopied(true), () => {})
  return (
    <>
      <p className="card-note">Give them this now. You can’t see it again after closing this.</p>
      <p className="temporary-password">{password}</p>
      <p className="form-hint">
        It works until {whenLabel(until, now)}. After logging in with it, they choose a password of their own.
      </p>
      {/* Browsers only allow copying on https and localhost */}
      {navigator.clipboard && (
        <button type="button" className="ghost-button" autoFocus onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      )}
    </>
  )
}

/**
 * What an admin can do with one account. Choosing something asks "are you sure?" first.
 * `onChanged` runs after a change, `onClose` when the pop-up closes.
 */
export default function ManageDialog({ account, onChanged, onClose }) {
  const notice = useNotice()
  const [action, setAction] = useState(null) // the one it is asking about
  const [given, setGiven] = useState(null) // the temporary password, once there is one
  const { busy, error, clearError, onSubmit } = useSubmit(async () => {
    const answer = await action.run(account.id)
    onChanged()
    if (answer?.password) return setGiven({ ...answer, now: Date.now() })
    onClose()
    notice(action.done(account.name))
  })
  const back = () => {
    clearError()
    setAction(null)
  }

  if (given) {
    return (
      <Dialog title={`Temporary password for ${account.name}`} onClose={onClose}>
        <TemporaryPassword {...given} />
      </Dialog>
    )
  }
  if (action) {
    return (
      <Dialog title={action.question(account.name)} onClose={onClose}>
        <p className="card-note">{action.about}</p>
        <form className="form" onSubmit={onSubmit}>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className={`ghost-button ${action.danger ? 'is-danger' : 'is-primary'}`} disabled={busy}>
            {action.label}
          </button>
        </form>
        <button type="button" className="link-button" autoFocus onClick={back}>Back</button>
      </Dialog>
    )
  }
  return (
    <Dialog title={account.name} onClose={onClose}>
      <p className="details-subtitle manage-email">{account.email}</p>
      <ul className="row-list">
        {actionsFor(account).map((item) => (
          <li key={item.label}>
            <button type="button" className={item.danger ? 'row row-button is-danger' : 'row row-button'} onClick={() => setAction(item)}>
              <strong>{item.label}</strong>
              <small>{item.about}</small>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}

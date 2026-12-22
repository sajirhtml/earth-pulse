import { useState } from 'react'
import { changePassword } from '../account/accountApi'
import Dialog from '../ui/Dialog'
import { useNotice } from '../ui/noticeContext'
import useSubmit from '../ui/useSubmit'
import { useAuth } from './authContext'

/** After logging in with a temporary password: choose your own before anything else works. */
export default function NewPasswordDialog() {
  const { pending, changeLogin, logout } = useAuth()
  const notice = useNotice()
  const [stuck, setStuck] = useState({ times: 0, reason: '' }) // log outs that didn't work
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    await changeLogin(() => changePassword(fields))
    notice('Your new password is saved')
  })

  // Closing the pop-up logs out. If that fails, a new `key` opens it again: the next person at
  // this computer mustn't be able to choose the password.
  const leave = () =>
    logout().catch((problem) => setStuck(({ times }) => ({ times: times + 1, reason: problem.message })))

  return (
    <Dialog key={stuck.times} title="Choose a new password" closeLabel="Log out" onClose={leave}>
      <p className="card-note">
        {pending.name}, you logged in with a temporary password. Choose your own to continue.
      </p>
      <form className="form" onSubmit={onSubmit}>
        <label>
          New password
          <input name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
        </label>
        <p className="form-hint">At least 8 characters.</p>
        {(error || stuck.reason) && <p className="form-error" role="alert">{error || stuck.reason}</p>}
        <button type="submit" className="ghost-button is-primary" disabled={busy}>Save password</button>
      </form>
    </Dialog>
  )
}

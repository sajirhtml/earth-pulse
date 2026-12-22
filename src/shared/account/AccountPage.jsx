import { useState } from 'react'
import { useAuth } from '../auth/authContext'
import LoginPrompt from '../auth/LoginPrompt'
import Page from '../nav/Page'
import { go } from '../nav/path'
import MyReports from '../reports/MyReports'
import Dialog from '../ui/Dialog'
import { useNotice } from '../ui/noticeContext'
import useSubmit from '../ui/useSubmit'
import { changePassword, deleteAccount, logoutOthers, saveProfile } from './accountApi'

function ProfileCard() {
  const { user, changeLogin } = useAuth()
  const notice = useNotice()
  const [email, setEmail] = useState(user.email)
  // The server treats capitals and spaces the same way.
  const emailChanged = email.trim().toLowerCase() !== user.email
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    await changeLogin(() => saveProfile(fields))
    notice('Your changes are saved')
  })

  return (
    <article className="card">
      <h3 className="card-title">Profile</h3>
      <form className="form" onSubmit={onSubmit}>
        <label>
          Name
          <input name="name" autoComplete="name" maxLength={100} defaultValue={user.name} required />
        </label>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            maxLength={190}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        {emailChanged && (
          <label>
            Current password, to change the email you log in with
            <input name="currentPassword" type="password" autoComplete="current-password" required />
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="ghost-button" disabled={busy}>Save changes</button>
      </form>
    </article>
  )
}

function PasswordCard() {
  const { changeLogin } = useAuth()
  const notice = useNotice()
  const { busy, error, onSubmit } = useSubmit(async (fields, form) => {
    await changeLogin(() => changePassword(fields))
    form.reset()
    notice('Your password is changed. Your other devices are logged out.')
  })

  return (
    <article className="card">
      <h3 className="card-title">Password</h3>
      <form className="form" onSubmit={onSubmit}>
        <label>
          Current password
          <input name="currentPassword" type="password" autoComplete="current-password" required />
        </label>
        <label>
          New password
          <input name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
        </label>
        <p className="form-hint">At least 8 characters. Changing it logs out your other devices.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="ghost-button" disabled={busy}>Change password</button>
      </form>
    </article>
  )
}

function DevicesCard() {
  const { user, changeLogin } = useAuth()
  const notice = useNotice()
  const { busy, error, onSubmit } = useSubmit(async () => {
    await changeLogin(async () => {
      await logoutOthers()
      return user
    })
    notice('Your other devices are logged out')
  })

  return (
    <article className="card">
      <h3 className="card-title">Other devices</h3>
      <p className="card-note">Lost a phone, or left yourself logged in on a lab computer? Log out everywhere except here.</p>
      <form className="form" onSubmit={onSubmit}>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="ghost-button" disabled={busy}>Log out other devices</button>
      </form>
    </article>
  )
}

function DeleteCard() {
  const [asking, setAsking] = useState(false)
  return (
    <article className="card">
      <h3 className="card-title">Delete account</h3>
      <p className="card-note">Deletes your account and everything you saved. This can’t be undone.</p>
      <button type="button" className="ghost-button is-danger" onClick={() => setAsking(true)}>Delete account</button>
      {asking && <DeleteDialog onClose={() => setAsking(false)} />}
    </article>
  )
}

function DeleteDialog({ onClose }) {
  const { changeLogin } = useAuth()
  const notice = useNotice()
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    await changeLogin(() => deleteAccount(fields))
    go('/')
    notice('Your account is deleted')
  })

  return (
    <Dialog title="Delete your account?" closeLabel="Keep it" onClose={onClose}>
      <p className="card-note">
        Your profile and everything you saved in Air, Water and Land are deleted for good.
      </p>
      <form className="form" onSubmit={onSubmit}>
        <label>
          Your password, to confirm
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="ghost-button is-danger" disabled={busy}>Delete account</button>
      </form>
    </Dialog>
  )
}

/** /account: your own name, email, password, problem reports and devices. */
export default function AccountPage() {
  const { user } = useAuth()
  return (
    <Page title="Your account">
      {user ? (
        // The key gives each account its own fields, if someone else logs in from another tab.
        <div key={user.id} className="page-columns">
          <div className="page-column">
            <ProfileCard />
            <PasswordCard />
          </div>
          <div className="page-column">
            <MyReports />
            <DevicesCard />
            <DeleteCard />
          </div>
        </div>
      ) : (
        <LoginPrompt>Log in to change your name, email or password.</LoginPrompt>
      )}
    </Page>
  )
}

import { useEffect, useRef, useState } from 'react'
import { useAuth } from './authContext'

// The pop-up form for both "Log in" and "Sign up".
export default function AuthForm({ onClose }) {
  const { login, signup } = useAuth()
  const [isSignup, setIsSignup] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef(null)

  // showModal() dims the page, keeps the keyboard inside the form and closes on Escape.
  useEffect(() => {
    dialog.current.showModal()
  }, [])

  async function submit(event) {
    event.preventDefault()
    // Every <input name="..."> in the form is sent, so a new field only needs a new input.
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      await (isSignup ? signup(fields) : login(fields))
      onClose()
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="auth-dialog" onClose={onClose} aria-labelledby="auth-title">
      <div className="card">
        <header className="auth-header">
          <h2 id="auth-title" className="details-title">{isSignup ? 'Sign up' : 'Log in'}</h2>
          <button type="button" className="auth-link" onClick={() => dialog.current.close()}>
            Close
          </button>
        </header>

        <form className="auth-form" onSubmit={submit}>
          {isSignup && (
            <label>
              Name
              <input name="name" autoComplete="name" maxLength={100} required />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={isSignup ? 8 : undefined}
              required
            />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" className="ghost-button" disabled={busy}>
            {isSignup ? 'Create account' : 'Log in'}
          </button>
        </form>

        <button
          type="button"
          className="auth-link"
          onClick={() => {
            setIsSignup(!isSignup)
            setError('')
          }}
        >
          {isSignup ? 'Have an account? Log in' : 'New here? Sign up'}
        </button>
      </div>
    </dialog>
  )
}

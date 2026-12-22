import { useState } from 'react'
import Dialog from '../ui/Dialog'
import useSubmit from '../ui/useSubmit'
import { useAuth } from './authContext'

/** The pop-up form for both "Log in" and "Sign up". */
export default function AuthForm({ onClose }) {
  const { login, signup } = useAuth()
  const [isSignup, setIsSignup] = useState(false)
  const { busy, error, clearError, onSubmit } = useSubmit(async (fields) => {
    await (isSignup ? signup(fields) : login(fields))
    onClose()
  })

  return (
    <Dialog title={isSignup ? 'Sign up' : 'Log in'} onClose={onClose}>
      <form className="form" onSubmit={onSubmit}>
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
        <p className="form-hint">
          {isSignup ? 'At least 8 characters.' : 'Forgot your password? Ask an admin for a temporary one.'}
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="ghost-button is-primary" disabled={busy}>
          {isSignup ? 'Create account' : 'Log in'}
        </button>
      </form>

      <button
        type="button"
        className="link-button"
        onClick={() => {
          setIsSignup(!isSignup)
          clearError()
        }}
      >
        {isSignup ? 'Have an account? Log in' : 'New here? Sign up'}
      </button>
    </Dialog>
  )
}

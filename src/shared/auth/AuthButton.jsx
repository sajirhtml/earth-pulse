import { useState } from 'react'
import AuthForm from './AuthForm'
import { useAuth } from './authContext'
import './auth.css'

// Top bar: "Log in", or your name and "Log out".
export default function AuthButton() {
  const { user, logout } = useAuth()
  const [formOpen, setFormOpen] = useState(false)
  const [error, setError] = useState('')

  if (user) {
    return (
      <div className="auth-user">
        {error && <span className="feed-warning" role="alert">{error}</span>}
        <span className="feed-pill auth-name">{user.name}</span>
        <button
          type="button"
          className="ghost-button"
          onClick={() => {
            setError('')
            logout().catch((problem) => setError(problem.message))
          }}
        >
          Log out
        </button>
      </div>
    )
  }

  return (
    <>
      <button type="button" className="ghost-button" onClick={() => setFormOpen(true)}>
        Log in
      </button>
      {formOpen && <AuthForm onClose={() => setFormOpen(false)} />}
    </>
  )
}

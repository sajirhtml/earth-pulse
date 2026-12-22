import { useAuth } from './authContext'

/** What a page shows to someone who isn't logged in. `children` says why they should. */
export default function LoginPrompt({ children }) {
  const { ready, openLogin } = useAuth()
  if (!ready) return <p className="card-note">Checking your login…</p>
  return (
    <article className="card page-prompt">
      <p className="login-prompt-text">{children}</p>
      <button type="button" className="ghost-button is-primary" onClick={openLogin}>Log in</button>
    </article>
  )
}

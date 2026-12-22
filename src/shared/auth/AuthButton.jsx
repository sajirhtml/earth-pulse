import { useAuth } from './authContext'
import UserMenu from './UserMenu'
import './auth.css'

/** Top bar: "Log in", or your name with a menu. */
export default function AuthButton() {
  const { ready, failed, user, openLogin } = useAuth()

  // Showing "Log in" before we know would look like you had been logged out.
  if (!ready) return failed ? <span className="feed-pill">Can’t reach the server</span> : null
  if (user) return <UserMenu />
  return <button type="button" className="ghost-button" onClick={openLogin}>Log in</button>
}

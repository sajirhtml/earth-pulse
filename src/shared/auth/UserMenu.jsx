import Link from '../nav/Link'
import Menu from '../ui/Menu'
import { useNotice } from '../ui/noticeContext'
import { useAuth } from './authContext'

/** Top bar: your name, opening a menu with your account and log out. */
export default function UserMenu() {
  const { user, logout } = useAuth()
  const notice = useNotice()

  return (
    <Menu label={`${user.name}, account menu`} className="user-button" button={<span>{user.name}</span>}>
      <div className="user-summary">
        <strong>{user.name}</strong>
        <small>{user.email}</small>
        {user.role === 'ADMIN' && <span className="chip">Admin</span>}
      </div>
      <Link to="/account" className="menu-item">Your account</Link>
      <button
        type="button"
        className="menu-item"
        onClick={() => logout().catch((problem) => notice(problem.message))}
      >
        Log out
      </button>
    </Menu>
  )
}

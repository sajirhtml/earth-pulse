import { useState } from 'react'
import Link from '../nav/Link'
import ReportDialog from '../reports/ReportDialog'
import Menu from '../ui/Menu'
import { useNotice } from '../ui/noticeContext'
import { useAuth } from './authContext'

/** Top bar: your name, opening a menu with your account, a problem report and log out. */
export default function UserMenu() {
  const { user, logout } = useAuth()
  const notice = useNotice()
  const [reporting, setReporting] = useState(false)

  return (
    <>
      <Menu label={`${user.name}, account menu`} className="user-button" button={<span>{user.name}</span>}>
        <div className="user-summary">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          {user.role === 'ADMIN' && <span className="chip">Admin</span>}
        </div>
        {user.role === 'ADMIN' && <Link to="/admin" className="menu-item">Admin pages</Link>}
        <Link to="/account" className="menu-item">Your account</Link>
        <button type="button" className="menu-item" onClick={() => setReporting(true)}>Report a problem</button>
        <button
          type="button"
          className="menu-item"
          onClick={() => logout().catch((problem) => notice(problem.message))}
        >
          Log out
        </button>
      </Menu>
      {reporting && <ReportDialog onClose={() => setReporting(false)} />}
    </>
  )
}

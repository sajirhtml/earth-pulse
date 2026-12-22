import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/authContext'
import useLiveData from '../live/useLiveData'
import Link from '../nav/Link'
import { dateLabel, whenLabel } from '../time'
import Pager from '../ui/Pager'
import { fetchUsers } from './adminApi'
import ManageDialog from './ManageDialog'

const FILTERS = [['all', 'All'], ['admins', 'Admins'], ['suspended', 'Suspended']]
const TYPING_MS = 300

function AccountRow({ account, isMe, now, onManage }) {
  const { name, email, role, suspended, temporaryPassword, online, lastLoginAt, createdAt } = account
  const saved = account.saved.filter(({ count }) => count > 0)
  return (
    <li className="row account-row">
      <div>
        <p className="account-name">
          <strong>{name}</strong>
          {isMe && <span className="chip">You</span>}
          {role === 'ADMIN' && <span className="chip">Admin</span>}
          {suspended && <span className="dot-tag" style={{ '--dot-color': 'var(--warning)' }}>Suspended</span>}
          {temporaryPassword && <span className="dot-tag" style={{ '--dot-color': 'var(--muted)' }}>Temporary password</span>}
        </p>
        <p className="row-note">{email}</p>
      </div>
      <div>
        {online && <p><span className="dot-tag">Online now</span></p>}
        {!online && <p>{lastLoginAt ? `Last login ${whenLabel(lastLoginAt, now)}` : 'No login recorded'}</p>}
        <p className="row-note">Joined {dateLabel(createdAt)}</p>
      </div>
      <div>
        {saved.map(({ what, count }) => <p key={what}>{what}: <span className="account-count">{count}</span></p>)}
        {!saved.length && <p className="row-note">Nothing saved</p>}
      </div>
      {isMe ? (
        <Link to="/account" className="ghost-button">Your account</Link>
      ) : (
        <button type="button" className="ghost-button" aria-label={`Manage ${name}`} onClick={onManage}>Manage</button>
      )}
    </li>
  )
}

/** Search accounts, change roles, suspend, delete, and help with forgotten passwords. */
export default function Users() {
  const { user: me } = useAuth()
  const [text, setText] = useState('') // in the search box
  const [query, setQuery] = useState({ q: '', show: 'all', page: 1 }) // asked for
  const [managing, setManaging] = useState(null)
  const list = useRef(null)
  const load = useCallback(() => fetchUsers(query), [query])
  const { data, at, error, reload } = useLiveData(load, 'users')

  // Searches when you stop typing for a moment, and not for every letter.
  useEffect(() => {
    const search = () => setQuery((current) => (current.q === text ? current : { ...current, q: text, page: 1 }))
    const timer = setTimeout(search, TYPING_MS)
    return () => clearTimeout(timer)
  }, [text])

  const showPage = (page) => {
    setQuery((current) => ({ ...current, page }))
    list.current.scrollIntoView()
  }

  return (
    <article ref={list} className="card">
      <div className="admin-tools">
        <input
          type="search"
          aria-label="Search accounts"
          placeholder="Search by name or email"
          maxLength={100}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="segments" role="group" aria-label="Which accounts">
          {FILTERS.map(([show, label]) => (
            <button
              key={show}
              type="button"
              className="segment"
              aria-pressed={query.show === show}
              onClick={() => setQuery((current) => ({ ...current, show, page: 1 }))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <p className="card-note">Loading…</p>}
      {data && (
        <>
          <p className="card-note" role="status">
            {data.total === 0 ? 'No account matches.' : `${data.total} ${data.total === 1 ? 'account' : 'accounts'}, newest first`}
          </p>
          <ul className="row-list">
            {data.users.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                isMe={account.id === me.id}
                now={at}
                onManage={() => setManaging(account)}
              />
            ))}
          </ul>
          <Pager page={data.page} pages={data.pages} onPage={showPage} />
        </>
      )}
      {managing && (
        <ManageDialog
          // As it is now, if it's still in the list
          account={data?.users.find((account) => account.id === managing.id) ?? managing}
          onChanged={reload}
          onClose={() => setManaging(null)}
        />
      )}
    </article>
  )
}

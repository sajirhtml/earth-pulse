import { useAuth } from '../auth/authContext'
import LoginPrompt from '../auth/LoginPrompt'
import { useLive } from '../live/liveContext'
import useLiveData from '../live/useLiveData'
import Link from '../nav/Link'
import Page from '../nav/Page'
import { usePath } from '../nav/path'
import { fetchStats } from './adminApi'
import Announcements from './Announcements'
import Reports from './Reports'
import Users from './Users'
import './admin.css'

const TABS = {
  '/admin': { label: 'Users', title: 'Users', Content: Users },
  '/admin/reports': { label: 'Reports', title: 'Problem reports', Content: Reports },
  '/admin/announcements': { label: 'Announcements', title: 'Announcements', Content: Announcements },
}
const COUNTS = [
  ['users', 'Accounts'],
  ['online', 'Online now'],
  ['admins', 'Admins'],
  ['suspended', 'Suspended'],
  ['openReports', 'Open reports'],
]

function Counts() {
  const { data, reload } = useLiveData(fetchStats, 'users')
  useLive('reports', reload)
  return (
    <dl className="data-grid admin-counts">
      {COUNTS.map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{data ? data[key] : '–'}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * /admin and the pages under it. Anyone who isn't an admin only gets a message here. The server
 * checks it too, on every request: that is what keeps them out, and this only explains it.
 */
export default function AdminPage() {
  const { user } = useAuth()
  const path = usePath()
  const { title, Content } = TABS[path]

  if (!user) return <Page title={title}><LoginPrompt>This page is for admins. Log in with an admin account.</LoginPrompt></Page>
  if (user.role !== 'ADMIN') {
    return (
      <Page title={title}>
        <article className="card page-prompt">
          <p>This page is for admins, and your account isn’t one.</p>
          <Link to="/" className="ghost-button">Back to the map</Link>
        </article>
      </Page>
    )
  }
  return (
    <Page title={title}>
      <nav className="segments" aria-label="Admin pages">
        {Object.entries(TABS).map(([to, { label }]) => (
          <Link key={to} to={to} className="segment" aria-current={to === path ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
      <Counts />
      <Content />
    </Page>
  )
}

import Link from '../nav/Link'
import useStats from './useStats'

/** The home page's card for admins: what needs an answer, and how many people there are. */
export default function AdminCard() {
  const stats = useStats()
  return (
    <article className="card">
      <h3 className="card-title">Admin pages</h3>
      <dl className="data-grid">
        <div><dt>Open reports</dt><dd>{stats?.openReports ?? '–'}</dd></div>
        <div><dt>Accounts</dt><dd>{stats?.users ?? '–'}</dd></div>
        <div><dt>Online now</dt><dd>{stats?.online ?? '–'}</dd></div>
        <div><dt>Suspended</dt><dd>{stats?.suspended ?? '–'}</dd></div>
      </dl>
      <div className="card-actions">
        <Link to="/admin/reports" className="ghost-button">Problem reports</Link>
        <Link to="/admin" className="ghost-button">Users</Link>
      </div>
    </article>
  )
}

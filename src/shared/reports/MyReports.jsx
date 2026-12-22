import { useState } from 'react'
import useLiveData from '../live/useLiveData'
import ReportDialog from './ReportDialog'
import ReportRow from './ReportRow'
import { fetchMyReports } from './reportsApi'

const SHOWN = 3

/** Account page: the problems you reported, with the answers. */
export default function MyReports() {
  const { data: reports, at, error } = useLiveData(fetchMyReports, 'reports')
  const [writing, setWriting] = useState(false)
  const [all, setAll] = useState(false)

  let note = ''
  if (!reports) note = error || 'Loading…'
  else if (!reports.length) note = 'Something not working? Tell the admins. Their answer appears here and under the bell.'

  return (
    <article className="card">
      <h3 className="card-title">Problem reports</h3>
      {note && <p className="card-note">{note}</p>}
      {reports?.length > 0 && (
        <ul className="row-list">
          {(all ? reports : reports.slice(0, SHOWN)).map((report) => (
            <ReportRow key={report.id} report={report} now={at}>
              {!report.closedAt && <p className="row-note">Waiting for an answer</p>}
            </ReportRow>
          ))}
        </ul>
      )}
      {reports?.length > SHOWN && !all && (
        <button type="button" className="link-button" onClick={() => setAll(true)}>Show all {reports.length}</button>
      )}
      <div>
        <button type="button" className="ghost-button" onClick={() => setWriting(true)}>Report a problem</button>
      </div>
      {writing && <ReportDialog onClose={() => setWriting(false)} />}
    </article>
  )
}

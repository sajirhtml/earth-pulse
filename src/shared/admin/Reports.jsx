import { useCallback, useRef, useState } from 'react'
import useLiveData from '../live/useLiveData'
import ReportRow from '../reports/ReportRow'
import Dialog from '../ui/Dialog'
import { useNotice } from '../ui/noticeContext'
import Pager from '../ui/Pager'
import useSubmit from '../ui/useSubmit'
import { closeReport, fetchReports } from './adminApi'

const FILTERS = [['open', 'Open'], ['closed', 'Closed']]

function AnswerDialog({ report, onClosed, onClose }) {
  const notice = useNotice()
  const [answer, setAnswer] = useState('')
  const { busy, error, onSubmit } = useSubmit(async () => {
    await closeReport(report.id, answer)
    onClosed()
    onClose()
    notice(answer.trim() ? `Your answer is sent to ${report.user.name}` : 'The report is closed')
  })

  return (
    <Dialog title={`Answer ${report.user.name}`} closeLabel="Cancel" onClose={onClose}>
      <p className="card-note row-text">{report.message}</p>
      <form className="form" onSubmit={onSubmit}>
        <label>
          Your answer
          <textarea rows={5} maxLength={1000} value={answer} onChange={(event) => setAnswer(event.target.value)} />
        </label>
        <p className="form-hint">They get it as a notification. Answering closes the report.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="ghost-button is-primary" disabled={busy}>
          {answer.trim() ? 'Send answer' : 'Close without an answer'}
        </button>
      </form>
    </Dialog>
  )
}

/** Problems people told us about. Whoever has waited longest is first. */
export default function Reports() {
  const [query, setQuery] = useState({ show: 'open', page: 1 })
  const [answering, setAnswering] = useState(null)
  const list = useRef(null)
  const load = useCallback(() => fetchReports(query), [query])
  const { data, at, error, reload } = useLiveData(load, 'reports')

  const showPage = (page) => {
    setQuery((current) => ({ ...current, page }))
    list.current.scrollIntoView()
  }

  return (
    <article ref={list} className="card">
      <div className="segments" role="group" aria-label="Which reports">
        {FILTERS.map(([show, label]) => (
          <button
            key={show}
            type="button"
            className="segment"
            aria-pressed={query.show === show}
            onClick={() => setQuery({ show, page: 1 })}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <p className="card-note">Loading…</p>}
      {data && (
        <>
          {!data.total && <p className="card-note">{query.show === 'open' ? 'Every report has been answered.' : 'Nothing has been closed yet.'}</p>}
          <ul className="row-list">
            {data.reports.map((report) => (
              <ReportRow key={report.id} report={report} now={at}>
                {!report.closedAt && (
                  <button type="button" className="ghost-button" aria-label={`Answer ${report.user.name}`} onClick={() => setAnswering(report)}>
                    Answer
                  </button>
                )}
              </ReportRow>
            ))}
          </ul>
          <Pager page={data.page} pages={data.pages} onPage={showPage} />
        </>
      )}
      {answering && <AnswerDialog report={answering} onClosed={reload} onClose={() => setAnswering(null)} />}
    </article>
  )
}

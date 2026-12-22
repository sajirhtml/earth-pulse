import { whenLabel } from '../time'
import { TOPICS } from './topics'

/**
 * One problem report in a list, for its sender and for the admins. Only the admins' lists say
 * who sent it (`user`) and who closed it (`closedBy`). `children` is a button for under it.
 */
export default function ReportRow({ report, now, children }) {
  const { topic, message, answer, createdAt, closedAt, user, closedBy } = report
  return (
    <li className="row">
      <div className="row-head">
        <span className="chip">{TOPICS[topic]}</span>
        <time dateTime={createdAt}>{whenLabel(createdAt, now)}</time>
      </div>
      <p className="row-text">{message}</p>
      {user && <p className="row-note">From {user.name}, {user.email}</p>}
      {closedAt && (
        <div className="row-answer">
          <p className="row-note">
            {answer ? 'Answered' : 'Closed without an answer'}{closedBy && ` by ${closedBy}`}, {whenLabel(closedAt, now)}
          </p>
          {answer && <p className="row-text">{answer}</p>}
        </div>
      )}
      {children}
    </li>
  )
}

import Dialog from '../ui/Dialog'
import { useNotice } from '../ui/noticeContext'
import useSubmit from '../ui/useSubmit'
import { sendReport } from './reportsApi'
import { TOPICS } from './topics'

/** The form that tells the admins about a problem. */
export default function ReportDialog({ onClose }) {
  const notice = useNotice()
  const { busy, error, onSubmit } = useSubmit(async (fields) => {
    await sendReport(fields)
    onClose()
    notice('Your report is sent. You’ll get a notification when an admin answers it.')
  })

  return (
    <Dialog title="Report a problem" closeLabel="Cancel" onClose={onClose}>
      <form className="form" onSubmit={onSubmit}>
        <label>
          What is it about?
          <select name="topic">
            {Object.entries(TOPICS).map(([topic, label]) => <option key={topic} value={topic}>{label}</option>)}
          </select>
        </label>
        <label>
          What went wrong?
          <textarea name="message" rows={5} maxLength={1000} required />
        </label>
        <p className="form-hint">Say what you did and what you saw. The admins see your name and email with it.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="ghost-button is-primary" disabled={busy}>Send report</button>
      </form>
    </Dialog>
  )
}

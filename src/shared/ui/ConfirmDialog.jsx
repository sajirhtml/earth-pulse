import Dialog from './Dialog'
import useSubmit from './useSubmit'

/**
 * "Are you sure?" `children` says what will happen and `confirm` is the text on the button.
 * `action` does it. If that throws, the reason is shown and the question stays open.
 */
export default function ConfirmDialog({ title, confirm, danger = false, action, onClose, children }) {
  const { busy, error, onSubmit } = useSubmit(action)
  return (
    <Dialog title={title} closeLabel="Cancel" onClose={onClose}>
      {children}
      <form className="form" onSubmit={onSubmit}>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className={`ghost-button ${danger ? 'is-danger' : 'is-primary'}`} disabled={busy}>
          {confirm}
        </button>
      </form>
    </Dialog>
  )
}

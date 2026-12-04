import { PLANE_PATH } from '../lib/aircraft'

function AlertIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 4.6v4.2M8 10.6v.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function PulseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 8.5h3l1.6-4 3 8 1.7-4h3.7" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function PlaneCountIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="m4.5 11 2.6-3 1.8 2 2.6-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export default function AlertCard({ alert, count, onShow }) {
  return (
    <article className={`card alert-card is-${alert.level}`} aria-live="polite">
      <div className="chip-row">
        <span className="chip chip-level"><AlertIcon />{alert.label}</span>
        <span className="chip"><PulseIcon />Now</span>
        <span className="chip" title="Aircraft in view"><PlaneCountIcon />{count.toLocaleString()}</span>
      </div>
      <div className="alert-body">
        <div>
          <h2 className="alert-title">{alert.title}</h2>
          <p className="alert-hint">{alert.hint}</p>
        </div>
        <svg
          className="alert-plane"
          viewBox="0 0 24 24"
          aria-hidden="true"
          style={{ '--plane-heading': `${alert.target?.heading ?? 45}deg` }}
        >
          <path d={PLANE_PATH} />
        </svg>
      </div>
      {alert.target && (
        <button type="button" className="ghost-button" onClick={() => onShow(alert.target)}>
          Show on globe
        </button>
      )}
    </article>
  )
}

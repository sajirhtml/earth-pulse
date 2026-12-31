import { useState } from 'react'
import { useAuth } from '../../../shared/auth/authContext'
import {
  FLOW_STATUSES,
  INCIDENT_TYPES,
  incidentReportDistanceError,
  incidentMeta,
  roadCenter,
  statusColor,
  statusLabel,
} from '../traffic'

const SEVERITIES = ['low', 'moderate', 'high']
const MAX_LISTED = 10 // a big city can have hundreds; the map shows them all

function formatHistoryDate(value) {
  if (!value) return 'unknown date'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'unknown date'
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function TrafficCard({
  loading,
  error,
  segments,
  incidents,
  history = [],
  onLocateHistory = () => {},
  filteredIncidents,
  counts,
  enabledTypes,
  onToggleType,
  selectedIncident,
  selectedRoad,
  onSelectIncident,
  onSelectRoad,
  onFocusTraffic,
  onReportIncident,
  onRemoveIncident,
  defaultCoords,
  userCoords,
  feedState = 'idle',
  isDemo = false,
  message = '',
  nearbyOnly = false,
  showFlow = true,
  onToggleFlow,
}) {
  const { user, openLogin } = useAuth()
  const [showHistory, setShowHistory] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    type: 'accident',
    severity: 'moderate',
    title: '',
    roadName: '',
    description: '',
  })

  const canDeleteSelected =
    selectedIncident &&
    selectedIncident.source !== 'tomtom' &&
    user &&
    (user.role === 'ADMIN' || selectedIncident.userId === user.id)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const distanceError = incidentReportDistanceError(defaultCoords, userCoords)
    if (distanceError) {
      setFormError(distanceError)
      return
    }
    setFormError('')
    setSubmitting(true)
    try {
      const created = await onReportIncident({
        ...form,
        longitude: defaultCoords[0],
        latitude: defaultCoords[1],
      })
      setForm({ type: 'accident', severity: 'moderate', title: '', roadName: '', description: '' })
      setShowForm(false)
      if (created) onSelectIncident(created)
    } catch (err) {
      setFormError(err.message || 'Could not report incident')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!selectedIncident) return
    setFormError('')
    try {
      await onRemoveIncident(selectedIncident.id)
      onSelectIncident(null)
    } catch (err) {
      setFormError(err.message || 'Could not remove incident')
    }
  }

  let tagLabel = feedState === 'live' ? 'Live' : feedState === 'idle' ? 'Waiting' : 'Not live'
  let tagColor = feedState === 'live' ? 'var(--accent)' : 'var(--warning)'
  if (error || feedState === 'error') {
    tagLabel = 'Unavailable'
    tagColor = 'var(--critical)'
  } else if (loading) {
    tagLabel = 'Loading'
    tagColor = 'var(--warning)'
  }

  return (
    <article className="card land-traffic-card">
      <header className="details-header">
        <div>
          <h2 className="details-title">Road traffic</h2>
          <p className="details-subtitle">
            {nearbyOnly ? 'Within 5 km of you · ' : ''}
            {segments.length} {segments.length === 1 ? 'road' : 'roads'} · {filteredIncidents.length} of {incidents.length} incidents
          </p>
        </div>
        <span className="dot-tag" style={{ '--dot-color': tagColor }}>
          {tagLabel}
        </span>
      </header>

      {(error || message) && <p className="card-note" role="status">{error || message}</p>}
      {feedState === 'live' && <p className="card-note">Traffic data © TomTom</p>}

      <div className="land-flow-legend" aria-label="Road traffic flow colors">
        {FLOW_STATUSES.map((item) => (
          <span key={item.id}>
            <i style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>

      <div className="land-actions land-traffic-actions">
        <button type="button" className="ghost-button" onClick={onFocusTraffic}>
          Focus traffic map
        </button>
        <button
          type="button"
          className="ghost-button"
          onClick={onToggleFlow}
          aria-pressed={showFlow}
          title={showFlow ? 'Hide traffic flow colors' : 'Show traffic flow colors'}
        >
          {showFlow ? 'Hide flow colors' : 'Show flow colors'}
        </button>
        <button
          type="button"
          className="ghost-button"
          onClick={() => setShowHistory((open) => !open)}
          aria-pressed={showHistory}
        >
          {showHistory ? 'Hide accident history' : `Accident history (${history.length})`}
        </button>
        {user ? (
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              setFormError('')
              setShowForm((open) => !open)
            }}
          >
            {showForm ? 'Cancel report' : 'Report incident'}
          </button>
        ) : (
          <button type="button" className="ghost-button" onClick={openLogin}>
            Log in to report
          </button>
        )}
      </div>

      {showForm && (
        <form className="land-report-form" onSubmit={handleSubmit}>
          <div className="land-form-row">
            <label>
              <span>Type</span>
              <select
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                {INCIDENT_TYPES.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Severity</span>
              <select
                value={form.severity}
                onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
              >
                {SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>{sev}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <span>Title</span>
            <input
              type="text"
              required
              maxLength={100}
              placeholder="e.g. Lane blocked near intersection"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </label>
          <label>
            <span>Road name</span>
            <input
              type="text"
              maxLength={100}
              placeholder="e.g. Airport Road"
              value={form.roadName}
              onChange={(e) => setForm((f) => ({ ...f, roadName: e.target.value }))}
            />
          </label>
          <label>
            <span>Details</span>
            <textarea
              rows={2}
              maxLength={500}
              placeholder="Optional note about delays or diversions"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </label>
          {formError && <p className="card-note" role="alert">{formError}</p>}
          <button type="submit" className="ghost-button land-follow-button" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit at current map view'}
          </button>
        </form>
      )}

      <div className="land-incident-filters" role="group" aria-label="Filter traffic incidents by type">
        {INCIDENT_TYPES.map((item) => {
          const active = enabledTypes.has(item.id)
          const count = counts[item.id] ?? 0
          return (
            <button
              key={item.id}
              type="button"
              className={`land-filter-chip${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => onToggleType(item.id)}
            >
              <i style={{ background: item.color }} />
              <span>{item.label}</span>
              <span className="land-filter-count">{count}</span>
            </button>
          )
        })}
      </div>

      {selectedRoad && (
        <div className="land-incident-detail">
          <div className="land-incident-detail-head">
            <span className="dot-tag" style={{ '--dot-color': statusColor(selectedRoad.properties.status) }}>
              {statusLabel(selectedRoad.properties.status)}
            </span>
            <button type="button" className="land-incident-clear" onClick={() => onSelectRoad(null)}>
              Clear
            </button>
          </div>
          <p className="land-incident-title">{selectedRoad.properties.name}</p>
          <dl className="data-grid">
            <div><dt>Current speed</dt><dd>{Math.round(selectedRoad.properties.speedKmh)} km/h</dd></div>
            <div><dt>Free-flow</dt><dd>{Math.round(selectedRoad.properties.freeFlowKmh)} km/h</dd></div>
          </dl>
        </div>
      )}

      {selectedIncident && (
        <div className="land-incident-detail">
          <div className="land-incident-detail-head">
            <span className="dot-tag" style={{ '--dot-color': incidentMeta(selectedIncident.type).color }}>
              {incidentMeta(selectedIncident.type).label}
            </span>
            <button type="button" className="land-incident-clear" onClick={() => onSelectIncident(null)}>
              All incidents
            </button>
          </div>
          <p className="land-incident-title">{selectedIncident.title}</p>
          {selectedIncident.description && (
            <p className="land-incident-desc">{selectedIncident.description}</p>
          )}
          <dl className="data-grid">
            <div><dt>Road</dt><dd>{selectedIncident.roadName || '—'}</dd></div>
            <div><dt>Severity</dt><dd>{selectedIncident.severity}</dd></div>
          </dl>
          {canDeleteSelected && (
            <div className="land-actions">
              <button type="button" className="ghost-button" onClick={handleDelete}>
                Remove incident
              </button>
            </div>
          )}
        </div>
      )}

      {!selectedIncident && !selectedRoad && (
        filteredIncidents.length > 0 ? (
          <ul className="land-incident-list">
            {filteredIncidents.slice(0, MAX_LISTED).map((item) => {
              const meta = incidentMeta(item.type)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="land-incident-row"
                    onClick={() => onSelectIncident(item)}
                  >
                    <span className="land-incident-row-head">
                      <span className="land-incident-row-title">{item.title}</span>
                      <span className="land-incident-badge" style={{ '--dot-color': meta.color }}>
                        {meta.label}
                      </span>
                    </span>
                    <span className="land-incident-row-desc">
                      {[item.roadName, item.severity].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          !loading && <p className="card-note">No incidents match the selected filters.</p>
        )
      )}

      {!selectedIncident && !selectedRoad && filteredIncidents.length > MAX_LISTED && (
        <p className="card-note">And {filteredIncidents.length - MAX_LISTED} more on the map.</p>
      )}

      {!selectedIncident && !selectedRoad && segments.length > 0 && (
        <div className="land-corridor-bar">
          {segments.slice(0, 3).map((seg) => (
            <button
              key={seg.properties.id}
              type="button"
              className="land-corridor-pill"
              onClick={() => onSelectRoad(seg, roadCenter(seg))}
            >
              <i style={{ background: statusColor(seg.properties.status) }} />
              <span>{seg.properties.name}</span>
            </button>
          ))}
        </div>
      )}

      {showHistory && (
        <section className="land-history" aria-label="Traffic accident history">
          <div className="land-history-head">
            <h3>Accident history</h3>
            <button type="button" className="land-incident-clear" onClick={() => setShowHistory(false)}>
              Hide
            </button>
          </div>
          <p className="land-history-note">
            Cleared accident reports ({history.length}), newest first.{isDemo && ' They include made-up demo ones.'}
          </p>
          {history.length > 0 ? (
            <ul className="land-history-list">
              {history.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="land-history-row"
                    onClick={() => onLocateHistory(item)}
                    title="Show location on map"
                  >
                    <span className="land-history-row-head">
                      <span className="land-history-row-title">{item.title}</span>
                      <span className="land-history-status">Cleared</span>
                    </span>
                    <span className="land-history-meta">
                      {formatHistoryDate(item.reportedAt)} · {item.roadName || 'Road not specified'} · {item.severity}
                    </span>
                    {item.description && <span className="land-history-desc">{item.description}</span>}
                    <span className="land-history-meta">
                      {item.resolvedAt ? `Cleared ${formatHistoryDate(item.resolvedAt)}` : 'Cleared'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card-note">No past accidents yet.</p>
          )}
        </section>
      )}
    </article>
  )
}

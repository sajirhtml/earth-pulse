import { altitudeBand, formatVerticalRate } from '../aircraft'
import { estimateNote } from '../useGlide'

function sourceNote(source, live) {
  if (!source) return 'Demo traffic, not live data'
  if (!live) return `Last data from ${source}. The feed is not answering right now.`
  return `Live ADS-B data from ${source}. ${estimateNote()}`
}

export default function AircraftDetails({ aircraft, source, live, onFollow, saved, onWatch }) {
  if (!aircraft) {
    return (
      <article className="card">
        <h2 className="card-title">Selected aircraft</h2>
        <p className="card-note">Select an aircraft on the globe to see its telemetry.</p>
      </article>
    )
  }

  const band = altitudeBand(aircraft.altitude)
  const lastSeen = aircraft.lastContact
    ? aircraft.lastContact.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '—'

  return (
    <article className="card">
      <header className="details-header">
        <div>
          <h2 className="details-title">{aircraft.callsign}</h2>
          <p className="details-subtitle">{aircraft.description}</p>
        </div>
        <span className="dot-tag" style={{ '--dot-color': band.color }}>{band.name}</span>
      </header>
      <dl className="data-grid">
        <div><dt>ICAO address</dt><dd>{aircraft.icao24}</dd></div>
        <div><dt>Squawk</dt><dd>{aircraft.squawk}</dd></div>
        <div><dt>Vertical rate</dt><dd>{formatVerticalRate(aircraft.verticalRate)}</dd></div>
        <div><dt>Status</dt><dd>{aircraft.onGround ? 'On ground' : 'Airborne'}</dd></div>
        <div><dt>Last contact</dt><dd>{lastSeen}</dd></div>
        <div><dt>Position</dt><dd>{aircraft.latitude.toFixed(3)}, {aircraft.longitude.toFixed(3)}</dd></div>
      </dl>
      <button type="button" className="ghost-button follow-button" onClick={() => onFollow(aircraft)}>
        Follow aircraft
      </button>
      {onWatch && (
        <button type="button" className="ghost-button watch-button" onClick={() => onWatch(aircraft)}>
          {saved ? 'Edit watchlist entry' : 'Save to watchlist'}
        </button>
      )}
      <p className="card-note">{sourceNote(source, live)}</p>
    </article>
  )
}

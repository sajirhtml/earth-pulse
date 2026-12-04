import { altitudeBand, formatVerticalRate } from '../lib/aircraft'

export default function AircraftDetails({ aircraft }) {
  if (!aircraft) {
    return (
      <article className="card details-card">
        <h2 className="card-title">Selected aircraft</h2>
        <p className="details-empty">Select an aircraft on the globe to see its telemetry.</p>
      </article>
    )
  }

  const band = altitudeBand(aircraft.altitude)
  const lastSeen = aircraft.lastContact
    ? aircraft.lastContact.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '—'

  return (
    <article className="card details-card">
      <header className="details-header">
        <div>
          <h2 className="details-callsign">{aircraft.callsign}</h2>
          <p className="details-origin">{aircraft.originCountry}</p>
        </div>
        <span className="band-tag" style={{ '--band-color': band.color }}>{band.name}</span>
      </header>
      <dl className="data-grid">
        <div><dt>ICAO address</dt><dd>{aircraft.icao24}</dd></div>
        <div><dt>Squawk</dt><dd>{aircraft.squawk}</dd></div>
        <div><dt>Vertical rate</dt><dd>{formatVerticalRate(aircraft.verticalRate)}</dd></div>
        <div><dt>Status</dt><dd>{aircraft.onGround ? 'On ground' : 'Airborne'}</dd></div>
        <div><dt>Last contact</dt><dd>{lastSeen}</dd></div>
        <div><dt>Position</dt><dd>{aircraft.latitude.toFixed(3)}, {aircraft.longitude.toFixed(3)}</dd></div>
      </dl>
    </article>
  )
}

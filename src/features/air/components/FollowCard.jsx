import { formatAltitude, formatSpeed, formatVerticalRate } from '../aircraft'
import { countryOf } from '../countries'
import { estimateNote } from '../useGlide'

const NOTES = {
  ok: 'The line shows where this flight has been in the last 10 minutes, since you started following it. Drag the map to stop.',
  lost: 'No signal from this aircraft right now. Shown up to a minute’s flight past where it was last seen.',
  offline: 'The live feed is not answering. Shown up to a minute’s flight past where it was last seen.',
  demo: 'This is demo traffic, so it does not move.',
}

function formatUtc(date) {
  return date ? `${date.toLocaleTimeString('en-GB', { timeZone: 'UTC' })} UTC` : '—'
}

export default function FollowCard({ followed, onStop, saved, onWatch }) {
  const { aircraft, signal } = followed

  return (
    <article className="card">
      <header className="details-header">
        <div>
          <h2 className="details-title">{aircraft.callsign}</h2>
          <p className="details-subtitle">{aircraft.description}</p>
        </div>
        <span className="dot-tag" style={{ '--dot-color': signal === 'ok' ? 'var(--accent)' : 'var(--warning)' }}>
          Following
        </span>
      </header>
      <dl className="data-grid">
        <div><dt>Altitude</dt><dd>{aircraft.onGround ? 'On ground' : formatAltitude(aircraft.altitude)}</dd></div>
        <div><dt>Speed</dt><dd>{formatSpeed(aircraft.speed)}</dd></div>
        <div><dt>Vertical rate</dt><dd>{formatVerticalRate(aircraft.verticalRate)}</dd></div>
        <div><dt>Country of registration</dt><dd>{countryOf(aircraft.icao24) ?? 'Unknown'}</dd></div>
        <div><dt>Last update</dt><dd>{formatUtc(aircraft.lastContact)}</dd></div>
        <div><dt>ICAO address</dt><dd>{aircraft.icao24}</dd></div>
      </dl>
      <button type="button" className="ghost-button follow-button" onClick={onStop}>Stop following</button>
      {onWatch && (
        <button type="button" className="ghost-button watch-button" onClick={() => onWatch(aircraft)}>
          {saved ? 'Edit watchlist entry' : 'Save to watchlist'}
        </button>
      )}
      <p className="card-note" role="status">{NOTES[signal]} {signal === 'ok' && estimateNote()}</p>
    </article>
  )
}

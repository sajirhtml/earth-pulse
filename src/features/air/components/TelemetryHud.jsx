import Rolling from '../../../shared/ui/Rolling'
import { ALTITUDE_BANDS, formatCoord } from '../aircraft'

function Coord({ label, value, reported, axis }) {
  const { number, hemisphere } = formatCoord(value, axis, 3)
  return (
    <div className="hud-coord">
      <span className="hud-coord-label">{label}</span>
      <span className="hud-coord-value">
        <Rolling text={number} spoken={formatCoord(reported, axis, 3).number} /> <span className="hud-coord-hemi">{hemisphere}</span>
      </span>
    </div>
  )
}

/**
 * The selected aircraft's numbers. `position` is where it's drawn, [lng, lat], and ticks along with
 * it. Screen readers only hear the reported position, which changes when a report comes in.
 */
export default function TelemetryHud({ aircraft, position: [lng, lat] }) {
  const speed = aircraft.speed == null ? '—' : Math.round(aircraft.speed * 3.6).toLocaleString()
  const altitude = aircraft.altitude == null ? '—' : Math.round(aircraft.altitude).toLocaleString()
  const heading = aircraft.heading == null ? '—' : `${Math.round(aircraft.heading)}°`

  return (
    <section className="hud-readout" aria-label="Selected aircraft position">
      <Coord label="Lat" value={lat} reported={aircraft.latitude} axis="lat" />
      <Coord label="Lon" value={lng} reported={aircraft.longitude} axis="lng" />
      <div className="hud-chips">
        <div className="hud-chip"><strong><Rolling text={speed} /></strong><span>km/h</span></div>
        <div className="hud-chip"><strong><Rolling text={altitude} /></strong><span>m alt.</span></div>
        <div className="hud-chip"><strong><Rolling text={heading} /></strong><span>heading</span></div>
      </div>
      <ul className="hud-legend" aria-label="Altitude colors">
        {ALTITUDE_BANDS.map((band) => (
          <li key={band.id}><i style={{ background: band.color }} />{band.label}</li>
        ))}
      </ul>
    </section>
  )
}

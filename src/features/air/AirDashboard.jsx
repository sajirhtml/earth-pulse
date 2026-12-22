import { useState } from 'react'
import { formatAltitude, formatSpeed } from './aircraft'
import TrafficCard from './components/TrafficCard'
import WatchedButton from './components/WatchedButton'
import useWatchlist from './useWatchlist'
import { flyingFirst } from './watchlist'
import './air.css'

const SHOWN = 5

function YourAircraft({ onOpen }) {
  const { loaded, error, entries, aircraft, checked, liveFailed } = useWatchlist()
  const [all, setAll] = useState(false)
  const rows = flyingFirst(entries, aircraft)

  let note = ''
  if (!loaded) note = 'Loading your watchlist…'
  else if (error) note = error
  else if (!entries.length) note = 'Nothing saved yet. On the map, select an aircraft and press Save to watchlist.'
  else if (liveFailed) note = 'The live feed is not answering, so these statuses may be out of date.'

  return (
    <article className="card">
      <h3 className="card-title">Your aircraft</h3>
      {note && <p className="card-note">{note}</p>}
      {rows.length > 0 && (
        <ul className="watch-list">
          {(all ? rows : rows.slice(0, SHOWN)).map(({ entry, aircraft: live }) => (
            <li key={entry.id} className="watch-entry">
              <WatchedButton
                entry={entry}
                aircraft={live}
                checked={checked}
                hint="Follow it on the map"
                onPress={() => onOpen(entry.icao24)}
              >
                {live && !live.onGround && (
                  <small className="watch-reading">
                    <span>{formatAltitude(live.altitude)}</span> <span>{formatSpeed(live.speed)}</span>
                  </small>
                )}
              </WatchedButton>
            </li>
          ))}
        </ul>
      )}
      {rows.length > SHOWN && !all && (
        <button type="button" className="link-button" onClick={() => setAll(true)}>Show all {rows.length}</button>
      )}
    </article>
  )
}

/**
 * Air's part of the home page. It's there for everyone who is logged in, also while Air is off.
 * `onOpen` shows an aircraft on the map: AirLayer gets it through useOpenRequest().
 */
export default function AirDashboard({ onOpen }) {
  return (
    <>
      <YourAircraft onOpen={onOpen} />
      <TrafficCard readOnly />
    </>
  )
}

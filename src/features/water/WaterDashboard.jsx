import { useEffect, useState } from 'react'
import { call } from '../../shared/api'

export default function WaterDashboard({ onOpen }) {
  const [data, setData] = useState({ watchlist: null, zones: null, error: '' })

  useEffect(() => {
    let active = true
    Promise.all([
      call('GET', '/api/water/watchlist'),
      call('GET', '/api/water/zones'),
    ])
      .then(([{ entries }, { zones }]) => {
        if (active) setData({ watchlist: entries, zones, error: '' })
      })
      .catch((error) => {
        if (active) setData((current) => ({ ...current, error: error.message }))
      })
    return () => { active = false }
  }, [])

  const note = data.error
    || (data.watchlist === null ? 'Loading your Water data…' : '')

  return (
    <>
      <article className="card">
        <h3 className="card-title">Your watched vessels</h3>
        {note && <p className={data.error ? 'water-inline-error' : 'card-note'} role={data.error ? 'alert' : undefined}>{note}</p>}
        {data.watchlist?.length
          ? (
            <ul className="row-list water-dashboard-list">
              {data.watchlist.map((entry) => (
                <li className="row" key={entry.id}>
                  <span>
                    <strong>{entry.name || 'Unknown vessel'}</strong>
                    <small>MMSI {entry.mmsi}</small>
                  </span>
                  <button type="button" className="ghost-button" onClick={() => onOpen(entry.mmsi)}>Show</button>
                </li>
              ))}
            </ul>
          )
          : data.watchlist && <p className="card-note">No vessels saved to your watchlist yet.</p>}
      </article>
      <article className="card">
        <h3 className="card-title">Your water zones</h3>
        {data.zones?.length
          ? (
            <ul className="row-list water-dashboard-list">
              {data.zones.map((zone) => (
                <li className="row" key={zone.id}>
                  <span>
                    <strong>{zone.name}</strong>
                    <small>{zone.corners.length} boundary points · charts and crossings update while the server is running</small>
                  </span>
                </li>
              ))}
            </ul>
          )
          : data.zones && <p className="card-note">No water zones saved yet.</p>}
      </article>
    </>
  )
}

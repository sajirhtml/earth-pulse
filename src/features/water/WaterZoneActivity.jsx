import { useEffect, useState } from 'react'
import { call } from '../../shared/api'
import { bucketWaterTraffic } from './waterTraffic'
import WaterTrafficChart from './WaterTrafficChart'

const REFRESH_MS = 60000
const RANGES = [
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
]

function eventTime(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

export default function WaterZoneActivity({ zoneId, onShowVessel }) {
  const [data, setData] = useState({ samples: null, events: [], error: '' })
  const [hours, setHours] = useState(24)

  useEffect(() => {
    let active = true
    let timer
    async function load() {
      try {
        const [traffic, history] = await Promise.all([
          call('GET', `/api/water/zones/${zoneId}/traffic`),
          call('GET', `/api/water/zones/${zoneId}/events`),
        ])
        if (active) setData({ samples: traffic.samples, events: history.events, error: '' })
      } catch (error) {
        if (active) setData((current) => ({ ...current, error: error.message }))
      }
      if (active) timer = window.setTimeout(load, REFRESH_MS)
    }
    load()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [zoneId])

  if (!data.samples) {
    return <p className={data.error ? 'water-inline-error' : 'card-note'} role={data.error ? 'alert' : undefined}>
      {data.error || 'Loading zone activity…'}
    </p>
  }

  const bars = bucketWaterTraffic(data.samples, hours)
  const latest = data.samples.at(-1)
  const total = latest
    ? latest.cargo + latest.tanker + latest.passenger + latest.fishing + latest.other + latest.unknown
    : null

  return (
    <section className="water-zone-activity">
      <h3 className="water-section-title">Vessel traffic · last 7 days</h3>
      {data.error && <p className="water-inline-error" role="alert">{data.error}</p>}
      {latest
        ? <p className="card-note">Latest sample: {total} vessels at {eventTime(latest.at)}.</p>
        : <p className="card-note">No counts yet. The server samples zones every five minutes while it is running.</p>}
      <div className="segments water-chart-ranges" role="group" aria-label="Traffic chart range">
        {RANGES.map((range) => (
          <button
            key={range.hours}
            type="button"
            className="segment"
            aria-pressed={hours === range.hours}
            onClick={() => setHours(range.hours)}
          >
            {range.label}
          </button>
        ))}
      </div>
      <WaterTrafficChart bars={bars} week={hours > 24} />

      <h3 className="water-section-title">Recent zone crossings</h3>
      {data.events.length
        ? (
          <ul className="row-list water-zone-events">
            {data.events.slice(0, 10).map((event) => (
              <li className="row" key={event.id}>
                <span>
                  <strong>{event.name || `MMSI ${event.mmsi}`}</strong>
                  <small>{event.event === 'ENTER' ? 'Entered' : 'Left'} · {eventTime(event.observedAt)}</small>
                </span>
                <button type="button" className="ghost-button" onClick={() => onShowVessel(event.mmsi)}>Show</button>
              </li>
            ))}
          </ul>
        )
        : <p className="card-note">No crossings recorded yet. Events appear when AIS reports show a vessel crossing the zone boundary.</p>}
    </section>
  )
}

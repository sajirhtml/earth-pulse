import { useEffect, useState } from 'react'
import { formatCoord, viewQuery } from '../aircraft'
import { fetchTraffic } from '../regionsApi'
import { formatClock } from '../time'
import { areaKm, bucketTraffic } from '../traffic'
import useRegions from '../useRegions'
import TrafficChart from './TrafficChart'

const REFRESH_MS = 60000
const FIRST_COUNT_MS = 10000 // a new area: look often, so its first count shows soon after it's made
const RANGES = [
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
]

function coordinates({ latitude, longitude }) {
  const part = (value, axis) => {
    const { number, hemisphere } = formatCoord(value, axis)
    return `${number} ${hemisphere}`
  }
  return `${part(latitude, 'lat')}, ${part(longitude, 'lng')}`
}

// The counts for one area. Mounted afresh for each area, so nothing carries over.
function Traffic({ regionId, hours, onHours }) {
  const [data, setData] = useState({ samples: null, at: 0, error: '' })

  useEffect(() => {
    let active = true
    let timer = null
    let counted = false
    async function load() {
      try {
        const samples = await fetchTraffic(regionId)
        counted = samples.length > 0
        if (active) setData({ samples, at: Date.now(), error: '' })
      } catch (error) {
        if (active) setData((previous) => ({ ...previous, error: error.message }))
      }
      if (active) timer = setTimeout(load, counted ? REFRESH_MS : FIRST_COUNT_MS)
    }
    load()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [regionId])

  const { samples, at, error } = data
  const problem = error && <p className="card-note watch-error" role="alert">{error}</p>
  if (!samples) return problem || <p className="card-note">Loading counts…</p>
  if (!samples.length) {
    return (
      <>
        {problem}
        <p className="card-note">
          No counts yet. The first one appears after about a minute, then one every 5 minutes while the server
          is running.
        </p>
      </>
    )
  }

  const latest = samples.at(-1)
  const bars = bucketTraffic(samples, hours, at)
  return (
    <>
      {problem}
      <div className="traffic-summary">
        <p>
          <strong>{latest.low + latest.mid + latest.high}</strong> in the air at {formatClock(latest.at)}
        </p>
        <div className="traffic-range" role="group" aria-label="Time shown">
          {RANGES.map((range) => (
            <button
              key={range.hours}
              type="button"
              className="watch-action"
              aria-pressed={hours === range.hours}
              onClick={() => onHours(range.hours)}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>
      <TrafficChart key={hours} bars={bars} week={hours > 24} now={at} />
    </>
  )
}

function AreaForm({ viewport, onSave, onCancel }) {
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setProblem('')
    const { lat, lon, radiusNm } = viewQuery(viewport)
    try {
      await onSave({ name, lat, lon, radius: radiusNm })
    } catch (error) {
      setProblem(error.message)
      setSaving(false)
    }
  }

  return (
    <form className="watch-form" onSubmit={submit}>
      <label>
        Name this area
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required autoFocus />
      </label>
      <p className="traffic-hint">
        Counts the planes around the middle of the map. Zoom in or out first to choose how wide.
      </p>
      {problem && <p className="watch-error" role="alert">{problem}</p>}
      <div className="watch-form-actions">
        <button type="button" className="ghost-button" onClick={onCancel}>Cancel</button>
        <button type="submit" className="ghost-button" disabled={saving || !viewport}>Save</button>
      </div>
    </form>
  )
}

/**
 * How busy your saved areas have been. `viewport` is what "Track this area" saves. On the home
 * page it's `readOnly`: adding and removing areas needs the map.
 */
export default function TrafficCard({ viewport, readOnly = false }) {
  const { loggedIn, loaded, error, regions, add, remove } = useRegions()
  const [chosenId, setChosenId] = useState(null)
  const [hours, setHours] = useState(24)
  const [adding, setAdding] = useState(false)
  const [removeError, setRemoveError] = useState('')
  const region = regions.find((item) => item.id === chosenId) ?? regions[0]

  const save = async (fields) => {
    const saved = await add(fields)
    setChosenId(saved.id)
    setAdding(false)
  }

  const confirmRemove = () => {
    if (!window.confirm(`Stop tracking ${region.name}? Its counts will be deleted.`)) return
    setRemoveError('')
    remove(region.id).catch((problem) => setRemoveError(problem.message))
  }

  let note = ''
  if (!loggedIn) note = 'Log in to track how busy an area is over time.'
  else if (!loaded) note = 'Loading your areas…'
  else if (error) note = error
  else if (!regions.length && readOnly) note = 'No areas yet. On the map, move to a place and press Track this area to count the planes there.'
  else if (!regions.length && !adding) note = 'Move the map over a place, then press Track this area to count the planes there.'

  return (
    <article className="card">
      <h2 className="card-title">Air traffic</h2>
      {note && <p className="card-note">{note}</p>}
      {removeError && <p className="card-note watch-error" role="alert">{removeError}</p>}
      {region && (
        <>
          <div className="traffic-area">
            <select aria-label="Area" value={region.id} onChange={(event) => setChosenId(Number(event.target.value))}>
              {regions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            {!readOnly && (
              <button type="button" className="watch-action" aria-label={`Remove ${region.name}`} onClick={confirmRemove}>
                Remove
              </button>
            )}
          </div>
          <p className="traffic-hint">Within {areaKm(region.radius)} km of {coordinates(region)}</p>
          <Traffic key={region.id} regionId={region.id} hours={hours} onHours={setHours} />
        </>
      )}
      {!readOnly && loggedIn && loaded && !error && (adding ? (
        <AreaForm viewport={viewport} onSave={save} onCancel={() => setAdding(false)} />
      ) : (
        <button type="button" className="ghost-button watch-button traffic-add" onClick={() => setAdding(true)}>
          Track this area
        </button>
      ))}
    </article>
  )
}

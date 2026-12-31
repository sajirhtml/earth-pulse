import { useEffect, useRef, useState } from 'react'
import { call } from '../../../shared/api'
import { useAuth } from '../../../shared/auth/authContext'
import { distanceMetres } from '../location'
import { PLACE_TYPES } from '../places'
import { addTripPoint, isPrecise, MAX_TRIPS } from '../trip'

const HOURS = [1, 4, 24]

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '—'
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`
  return `${(seconds / 3600).toFixed(1)} h`
}

function formatDistance(metres) {
  if (!Number.isFinite(metres)) return '—'
  if (metres >= 1000) return `${(metres / 1000).toFixed(1)} km`
  return `${Math.round(metres)} m`
}

export default function Module3Card({
  position,
  onViewTrip,
  onTripDeleted,
  onMapData,
  onBeginPlacePick,
  pickedPlaceCoords,
  onClearPickedPlace,
}) {
  const { user, openLogin } = useAuth()
  const shareToken = new URLSearchParams(window.location.search).get('share')
  const [places, setPlaces] = useState([])
  const [trips, setTrips] = useState([])
  const [shares, setShares] = useState([])
  const [placeName, setPlaceName] = useState('')
  const [placeCategory, setPlaceCategory] = useState('other')
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [route, setRoute] = useState(null)
  const [recording, setRecording] = useState(false)
  const [recordStartedAt, setRecordStartedAt] = useState(null)
  const [recordPath, setRecordPath] = useState([])
  const [shareHours, setShareHours] = useState(1)
  const [viewer, setViewer] = useState(null)
  const [viewerError, setViewerError] = useState('')
  const [pickedAddress, setPickedAddress] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const recordRef = useRef({ startedAt: null, path: [] })
  const positionRef = useRef(position)

  useEffect(() => {
    positionRef.current = position
  }, [position])

  useEffect(() => {
    if (!shareToken) return undefined
    let cancelled = false

    const load = async () => {
      try {
        const data = await call('GET', `/api/land/shared/${encodeURIComponent(shareToken)}`)
        if (!cancelled) {
          setViewer(data.share)
          setViewerError('')
        }
      } catch (err) {
        if (!cancelled) {
          setViewer(null)
          setViewerError(err.message)
        }
      }
    }
    load()
    const timer = window.setInterval(load, 5000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [shareToken])

  useEffect(() => {
    if (!user) return
    Promise.all([
      call('GET', '/api/land/places'),
      call('GET', '/api/land/trips'),
      call('GET', '/api/land/shares'),
    ]).then(([placeData, tripData, shareData]) => {
      setPlaces(placeData.places)
      setTrips(tripData.trips)
      setShares(shareData.shares)
      setError('')
    }).catch((err) => setError(err.message))
  }, [user])

  useEffect(() => {
    if (!pickedPlaceCoords) return undefined
    const controller = new AbortController()
    const [lon, lat] = pickedPlaceCoords
    const params = new URLSearchParams({ lat: String(lat), lon: String(lon) })
    fetch(`/api/land/address?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'Address lookup failed')
        return data
      })
      .then((data) => {
        setPickedAddress({
          key: pickedPlaceCoords.join(','),
          address: data.address || '',
          error: '',
        })
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setPickedAddress({
            key: pickedPlaceCoords.join(','),
            address: '',
            error: err.message,
          })
        }
      })
    return () => controller.abort()
  }, [pickedPlaceCoords])

  useEffect(() => {
    if (!recording) return undefined
    if (!isPrecise(position)) return undefined
    const pt = position.lngLat
    setRecordPath((current) => {
      const next = addTripPoint(current, pt)
      recordRef.current.path = next
      return next
    })
  }, [position, recording])

  useEffect(() => {
    if (!user) return undefined
    const hasActiveShare = shares.length > 0
    if (!hasActiveShare) return undefined
    let cancelled = false
    const send = async () => {
      const current = positionRef.current
      if (!current?.lngLat) return
      try {
        await call('PUT', '/api/land/shares/location', {
          latitude: current.lngLat[1],
          longitude: current.lngLat[0],
          accuracy: current.measuredAccuracy,
        })
      } catch (err) {
        if (!cancelled) setError(err.message)
      }
    }
    send()
    const timer = window.setInterval(send, 10000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [user, shares.length])

  useEffect(() => {
    const placeFeatures = places.map((place) => ({
      id: place.id,
      name: place.name,
      category: place.category,
      lngLat: [place.longitude, place.latitude],
    }))
    onMapData({
      places: placeFeatures,
      route,
      trips,
      viewer:
        viewer?.latitude != null && viewer?.longitude != null
          ? { lngLat: [viewer.longitude, viewer.latitude], accuracy: viewer.accuracy }
          : null,
      recordingPath: recording ? recordPath : [],
      placeDraft: pickedPlaceCoords,
    })
  }, [places, route, trips, viewer, recording, recordPath, pickedPlaceCoords, onMapData])

  if (shareToken) {
    return (
      <article className="card land-card">
        <header className="details-header">
          <div>
            <h2 className="details-title">Live location share</h2>
            <p className="details-subtitle">Watching a shared position</p>
          </div>
          <span className="dot-tag" style={{ '--dot-color': viewerError ? 'var(--critical)' : 'var(--accent)' }}>
            {viewerError ? 'Unavailable' : viewer ? 'Live' : 'Connecting'}
          </span>
        </header>
        {viewerError && <p className="land-error-text">{viewerError}</p>}
        {viewer && (
          <>
            <p className="card-note">{viewer.ownerName}'s shared location</p>
            <dl className="data-grid">
              <div><dt>Updated</dt><dd>{viewer.updatedAt ? new Date(viewer.updatedAt).toLocaleTimeString() : 'Waiting'}</dd></div>
              <div><dt>Expires</dt><dd>{new Date(viewer.expiresAt).toLocaleString()}</dd></div>
            </dl>
          </>
        )}
      </article>
    )
  }

  if (!user) {
    return (
      <article className="card land-card">
        <header className="details-header">
          <div>
            <h2 className="details-title">Places, trips and sharing</h2>
            <p className="details-subtitle">Personal Land tools</p>
          </div>
        </header>
        <p className="card-note">Log in to save places, plan routes, record trips and share your location.</p>
        <div className="land-actions">
          <button type="button" className="ghost-button land-follow-button" onClick={openLogin}>Log in</button>
        </div>
      </article>
    )
  }

  const savePlace = async () => {
    if (!pickedPlaceCoords) return setError('Choose a spot on the map first')
    setBusy(true)
    setError('')
    try {
      const data = await call('POST', '/api/land/places', {
        name: placeName,
        category: placeCategory,
        latitude: pickedPlaceCoords[1],
        longitude: pickedPlaceCoords[0],
      })
      setPlaces((current) => [...current, data.place])
      setPlaceName('')
      setPickedAddress(null)
      onClearPickedPlace()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const deletePlace = async (id) => {
    try {
      await call('DELETE', `/api/land/places/${encodeURIComponent(id)}`)
      setPlaces((current) => current.filter((place) => place.id !== id))
      setRoute(null)
    } catch (err) {
      setError(err.message)
    }
  }

  const planRoute = async () => {
    if (!fromId || !toId) return setError('Choose both a start place and destination')
    setBusy(true)
    setError('')
    try {
      const data = await call('GET', `/api/land/route?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`)
      setRoute(data.route)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const startTrip = () => {
    if (!position?.lngLat) return setError('Wait for a live position before starting a trip')
    if (trips.length >= MAX_TRIPS) return setError(`You can save up to ${MAX_TRIPS} trips. Delete one first.`)
    const startedAt = new Date()
    const path = isPrecise(position) ? [position.lngLat] : []
    recordRef.current = { startedAt, path }
    setRecordStartedAt(startedAt)
    setRecordPath(path)
    setRecording(true)
    setError('')
  }

  const stopTrip = async () => {
    if (!recording) return
    const startedAt = recordRef.current.startedAt
    const path = recordRef.current.path
    setRecording(false)
    setRecordStartedAt(null)
    if (path.length < 2) {
      setError('This trip needs at least two accurate points')
      setRecordPath([])
      return
    }
    let distance = 0
    for (let i = 1; i < path.length; i++) distance += distanceMetres(path[i - 1], path[i])
    const endedAt = new Date()
    setBusy(true)
    try {
      const data = await call('POST', '/api/land/trips', {
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        distance,
        path,
      })
      setTrips((current) => [data.trip, ...current])
      setRecordPath([])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const deleteTrip = async (id) => {
    try {
      await call('DELETE', `/api/land/trips/${encodeURIComponent(id)}`)
      setTrips((current) => current.filter((trip) => trip.id !== id))
      onTripDeleted(id)
    } catch (err) {
      setError(err.message)
    }
  }

  const createShare = async () => {
    if (!position?.lngLat) return setError('Wait for a live position before sharing')
    setBusy(true)
    setError('')
    try {
      const data = await call('POST', '/api/land/shares', {
        hours: shareHours,
        latitude: position.lngLat[1],
        longitude: position.lngLat[0],
        accuracy: position.measuredAccuracy,
      })
      setShares((current) => [data.share, ...current])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const revokeShare = async (id) => {
    try {
      await call('DELETE', `/api/land/shares/${encodeURIComponent(id)}`)
      setShares((current) => current.filter((share) => share.id !== id))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <article className="card land-card land-module3-card">
      <header className="details-header">
        <div>
          <h2 className="details-title">Places, trips and sharing</h2>
          <p className="details-subtitle">Saved Land tools</p>
        </div>
      </header>

      {error && <p className="land-error-text" role="alert">{error}</p>}

      <section className="land-module3-section">
        <h3>Saved places</h3>
        <div className="land-place-form">
          <input
            value={placeName}
            onChange={(event) => setPlaceName(event.target.value)}
            maxLength={40}
            placeholder="Place name"
            aria-label="Place name"
          />
          <select
            value={placeCategory}
            onChange={(event) => setPlaceCategory(event.target.value)}
            aria-label="Place type"
          >
            {Object.entries(PLACE_TYPES).map(([category, type]) => (
              <option key={category} value={category}>{type.label}</option>
            ))}
          </select>
          {!pickedPlaceCoords ? (
            <button type="button" className="ghost-button" disabled={busy} onClick={onBeginPlacePick}>
              Save spot
            </button>
          ) : (
            <>
              <div className="land-place-preview" aria-live="polite">
                <strong>{pickedAddress?.key === pickedPlaceCoords.join(',') && pickedAddress.address
                  ? pickedAddress.address
                  : pickedAddress?.key === pickedPlaceCoords.join(',') && pickedAddress.error
                    ? 'Address lookup unavailable'
                    : 'Looking up address…'}</strong>
                <span>
                  {Math.abs(pickedPlaceCoords[1]).toFixed(5)}° {pickedPlaceCoords[1] >= 0 ? 'N' : 'S'},
                  {' '}{Math.abs(pickedPlaceCoords[0]).toFixed(5)}° {pickedPlaceCoords[0] >= 0 ? 'E' : 'W'}
                </span>
                {pickedAddress?.key === pickedPlaceCoords.join(',') && pickedAddress.error && (
                  <span className="land-error-text">Address lookup unavailable; you can still save the coordinates.</span>
                )}
              </div>
              <div className="land-place-confirm">
                <button type="button" className="ghost-button land-follow-button" disabled={busy || !placeName.trim()} onClick={savePlace}>Save place</button>
                <button type="button" className="ghost-button" disabled={busy} onClick={onBeginPlacePick}>Choose again</button>
                <button type="button" className="ghost-button" disabled={busy} onClick={onClearPickedPlace}>Cancel</button>
              </div>
            </>
          )}
        </div>
        {places.length === 0 && <p className="card-note">No saved places yet.</p>}
        {places.length > 0 && (
          <div className="land-mini-list">
            {places.map((place) => (
              <div className="land-mini-row" key={place.id}>
                <button type="button" onClick={() => onViewTrip(null, place)}>
                  {place.name}<span>{PLACE_TYPES[place.category]?.label || PLACE_TYPES.other.label}</span>
                </button>
                <button type="button" className="land-inline-delete" onClick={() => deletePlace(place.id)}>Delete</button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="land-module3-section">
        <h3>Traffic-aware route</h3>
        <div className="land-route-form">
          <select value={fromId} onChange={(event) => setFromId(event.target.value)} aria-label="Start place">
            <option value="">Start place</option>
            {places.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
          </select>
          <select value={toId} onChange={(event) => setToId(event.target.value)} aria-label="Destination place">
            <option value="">Destination</option>
            {places.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
          </select>
          <button type="button" className="ghost-button" disabled={busy} onClick={planRoute}>Plan route</button>
        </div>
        {route && (
          <dl className="data-grid">
            <div><dt>Distance</dt><dd>{formatDistance(route.distanceMeters)}</dd></div>
            <div><dt>Travel time</dt><dd>{formatDuration(route.travelTimeSeconds)}</dd></div>
            <div><dt>Traffic delay</dt><dd>{route.provider === 'tomtom' && !route.liveTraffic ? '—' : formatDuration(route.trafficDelaySeconds)}</dd></div>
          </dl>
        )}
        {route && route.provider !== 'tomtom' && <p className="card-note">An estimate, not a live route.</p>}
        {route?.provider === 'tomtom' && !route.liveTraffic && (
          <p className="card-note">There's no live traffic data here, so the travel time doesn't include it.</p>
        )}
      </section>

      <section className="land-module3-section">
        <h3>Trip recorder</h3>
        <button
          type="button"
          className={recording ? 'ghost-button is-danger' : 'ghost-button land-follow-button'}
          disabled={busy}
          onClick={recording ? stopTrip : startTrip}
        >
          {recording ? 'Stop and save trip' : 'Start trip'}
        </button>
        {recording && <p className="card-note">Recording {recordPath.length} points since {recordStartedAt?.toLocaleTimeString()}.</p>}
        {recording && !isPrecise(position) && <p className="card-note">Waiting for a position that's accurate to 50 m.</p>}
        {trips.length === 0 && <p className="card-note">No recorded trips yet.</p>}
        {trips.length > 0 && (
          <div className="land-mini-list">
            {trips.map((trip) => (
              <div className="land-mini-row land-trip-row" key={trip.id}>
                <button type="button" onClick={() => onViewTrip(trip)}>
                  <strong>{formatDistance(trip.distance)}</strong>
                  <span>{trip.averageSpeedKmh} km/h avg · {formatDuration(trip.durationSeconds)}</span>
                </button>
                <button type="button" className="land-inline-delete" onClick={() => deleteTrip(trip.id)}>Delete</button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="land-module3-section">
        <h3>Location sharing</h3>
        <div className="land-share-form">
          <select value={shareHours} onChange={(event) => setShareHours(Number(event.target.value))} aria-label="Share duration">
            {HOURS.map((hours) => <option key={hours} value={hours}>{hours} hour{hours === 1 ? '' : 's'}</option>)}
          </select>
          <button type="button" className="ghost-button land-follow-button" disabled={busy} onClick={createShare}>Create share link</button>
        </div>
        {shares.length === 0 && <p className="card-note">Location sharing is off.</p>}
        {shares.map((share) => (
          <div className="land-share-row" key={share.id}>
            <div>
              <strong>Sharing until {new Date(share.expiresAt).toLocaleString()}</strong>
              <input readOnly value={`${window.location.origin}${window.location.pathname}?share=${share.token}`} onFocus={(event) => event.target.select()} />
            </div>
            <button type="button" className="land-inline-delete" onClick={() => revokeShare(share.id)}>Stop</button>
          </div>
        ))}
      </section>
    </article>
  )
}

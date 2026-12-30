import { useEffect, useMemo, useState } from 'react'
import { call } from '../../shared/api'
import { useAuth } from '../../shared/auth/authContext'
import { EMPTY_COLLECTION, suppressMapFeatureClicks, useGeoJsonSource, useMapLayer } from '../../shared/map/mapHooks'
import { useMap } from '../../shared/map/mapContext'
import WaterZoneActivity from './WaterZoneActivity'

const MAX_CORNERS = 100
const MAX_ZONES = 5

const ZONE_FILL = {
  id: 'water-zones-fill',
  type: 'fill',
  source: 'water-zones',
  paint: { 'fill-color': '#6fc2c9', 'fill-opacity': 0.14 },
}

const ZONE_OUTLINE = {
  id: 'water-zones-outline',
  type: 'line',
  source: 'water-zones',
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#6fc2c9', 'line-width': 2, 'line-opacity': 0.9 },
}

const DRAFT_LINE = {
  id: 'water-zone-draft-line',
  type: 'line',
  source: 'water-zone-draft',
  filter: ['==', ['geometry-type'], 'LineString'],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': '#d9a35f', 'line-width': 2, 'line-dasharray': [2, 1] },
}

const DRAFT_POINTS = {
  id: 'water-zone-draft-points',
  type: 'circle',
  source: 'water-zone-draft',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: {
    'circle-radius': 5,
    'circle-color': '#d9a35f',
    'circle-stroke-color': '#0b1112',
    'circle-stroke-width': 1.5,
  },
}

function zoneFeatures(zones) {
  return {
    type: 'FeatureCollection',
    features: zones.map((zone) => {
      const coordinates = zone.corners.map((corner) => [...corner])
      const first = coordinates[0]
      const last = coordinates[coordinates.length - 1]
      if (first[0] !== last[0] || first[1] !== last[1]) coordinates.push([...first])
      return {
        type: 'Feature',
        properties: { id: zone.id, name: zone.name },
        geometry: { type: 'Polygon', coordinates: [coordinates] },
      }
    }),
  }
}

function draftFeatures(corners) {
  const features = corners.length > 1
    ? [{
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: corners },
    }]
    : []
  return {
    type: 'FeatureCollection',
    features: [
      ...features,
      ...corners.map((coordinates, index) => ({
        type: 'Feature',
        properties: { index },
        geometry: { type: 'Point', coordinates },
      })),
    ],
  }
}

export default function WaterZones({ onShowVessel, onShowZone }) {
  const { ready, user, openLogin } = useAuth()
  const userId = user?.id ?? null
  return (
    <WaterZonesContent
      key={userId ?? 'visitor'}
      ready={ready}
      userId={userId}
      openLogin={openLogin}
      onShowVessel={onShowVessel}
      onShowZone={onShowZone}
    />
  )
}

function WaterZonesContent({ ready, userId, openLogin, onShowVessel, onShowZone }) {
  const map = useMap()
  const [zoneState, setZoneState] = useState({
    userId: null,
    zones: [],
    loading: false,
    error: '',
    loaded: false,
  })
  const [drawing, setDrawing] = useState(false)
  const [draft, setDraft] = useState([])
  const [name, setName] = useState('')
  const [editingZone, setEditingZone] = useState(null)
  const [saving, setSaving] = useState(false)
  const [activityZoneId, setActivityZoneId] = useState(null)

  const zones = useMemo(
    () => zoneState.userId === userId ? zoneState.zones : [],
    [zoneState.userId, zoneState.zones, userId],
  )
  const loading = Boolean(ready && userId !== null && zoneState.userId !== userId) || zoneState.loading
  const error = zoneState.userId === userId ? zoneState.error : ''
  const activityZone = zones.find((zone) => zone.id === activityZoneId) ?? zones[0]
  const savedZones = useMemo(() => (zones.length ? zoneFeatures(zones) : EMPTY_COLLECTION), [zones])
  const draftZone = useMemo(() => (draft.length ? draftFeatures(draft) : EMPTY_COLLECTION), [draft])

  useGeoJsonSource('water-zones', savedZones)
  useMapLayer(ZONE_FILL)
  useMapLayer(ZONE_OUTLINE)
  useGeoJsonSource('water-zone-draft', draftZone)
  useMapLayer(DRAFT_LINE)
  useMapLayer(DRAFT_POINTS)

  useEffect(() => {
    if (!ready || userId === null) return undefined

    let active = true
    call('GET', '/api/water/zones')
      .then(({ zones: loaded }) => {
        if (active) setZoneState({ userId, zones: loaded, loading: false, error: '', loaded: true })
      })
      .catch((loadError) => {
        if (active) setZoneState({ userId, zones: [], loading: false, error: loadError.message, loaded: false })
      })
    return () => { active = false }
  }, [ready, userId])

  useEffect(() => {
    if (!drawing) return undefined

    const doubleClickWasEnabled = map.doubleClickZoom.isEnabled()
    const canvas = map.getCanvas()
    const previousCursor = canvas.style.cursor
    const enableFeatureClicks = suppressMapFeatureClicks(map)
    map.doubleClickZoom.disable()
    canvas.style.cursor = 'crosshair'

    const addCorner = (event) => {
      setDraft((corners) => corners.length >= MAX_CORNERS
        ? corners
        : [...corners, [event.lngLat.lng, event.lngLat.lat]])
    }
    map.on('click', addCorner)
    return () => {
      map.off('click', addCorner)
      enableFeatureClicks()
      if (doubleClickWasEnabled) map.doubleClickZoom.enable()
      else map.doubleClickZoom.disable()
      canvas.style.cursor = previousCursor
    }
  }, [drawing, map])

  function startDrawing(zone = null) {
    setEditingZone(zone ? { ...zone, mode: 'redraw' } : null)
    setName(zone?.name ?? '')
    setDraft([])
    setZoneState((current) => ({ ...current, error: '' }))
    setDrawing(true)
  }

  function startRenaming(zone) {
    setEditingZone({ ...zone, mode: 'rename' })
    setName(zone.name)
    setDraft([])
    setZoneState((current) => ({ ...current, error: '' }))
    setDrawing(false)
  }

  function cancelEditing() {
    setDrawing(false)
    setEditingZone(null)
    setDraft([])
    setName('')
    setZoneState((current) => ({ ...current, error: '' }))
  }

  async function saveZone(event) {
    event.preventDefault()
    const corners = editingZone?.mode === 'rename' ? editingZone.corners : draft
    if (corners.length < 3) return

    setSaving(true)
    setZoneState((current) => ({ ...current, error: '' }))
    try {
      const body = { name, corners }
      if (editingZone) {
        const { zone } = await call('PUT', `/api/water/zones/${editingZone.id}`, body)
        setZoneState((current) => ({
          userId,
          zones: (current.userId === userId ? current.zones : []).map((item) => item.id === zone.id ? zone : item),
          loading: false,
          error: '',
          loaded: true,
        }))
      } else {
        const { zone } = await call('POST', '/api/water/zones', body)
        setZoneState((current) => ({
          userId,
          zones: [...(current.userId === userId ? current.zones : []), zone],
          loading: false,
          error: '',
          loaded: true,
        }))
      }
      cancelEditing()
    } catch (saveError) {
      setZoneState((current) => ({ ...current, userId, error: saveError.message }))
    } finally {
      setSaving(false)
    }
  }

  async function deleteZone(zone) {
    if (!window.confirm(`Delete the "${zone.name}" zone?`)) return
    setZoneState((current) => ({ ...current, error: '' }))
    try {
      await call('DELETE', `/api/water/zones/${zone.id}`)
      setZoneState((current) => ({
        userId,
        zones: (current.userId === userId ? current.zones : []).filter((item) => item.id !== zone.id),
        loading: false,
        error: '',
        loaded: true,
      }))
    } catch (deleteError) {
      setZoneState((current) => ({ ...current, userId, error: deleteError.message }))
    }
  }

  return (
    <article className="card water-card water-zones-card">
      <header className="details-header">
        <div>
          <h2 className="card-title">Saved zones</h2>
          <p className="details-subtitle">Draw and manage your named water areas</p>
        </div>
      </header>

      {!ready ? (
        <p className="card-note">Checking your account…</p>
      ) : userId !== null ? (
        <>
          {!drawing && !editingZone && (
            <button
              type="button"
              className="ghost-button"
              disabled={loading || !zoneState.loaded || zones.length >= MAX_ZONES}
              onClick={() => startDrawing()}
            >
              Draw zone
            </button>
          )}
          {zoneState.loaded && zones.length >= MAX_ZONES && (
            <p className="card-note">You can save up to {MAX_ZONES} zones. Delete one to draw another.</p>
          )}

          {(drawing || editingZone?.mode === 'rename') && (
            <form className="water-zone-form" onSubmit={saveZone}>
              <label htmlFor="water-zone-name">Zone name</label>
              <input
                id="water-zone-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={40}
                required
                autoFocus
              />
              {drawing && (
                <p className="card-note">
                  Click the map to add corners ({draft.length}/{MAX_CORNERS}). At least 3 are needed.
                </p>
              )}
              <div className="water-zone-actions">
                <button
                  type="submit"
                  className="ghost-button"
                  disabled={saving || name.trim().length === 0 || (drawing && draft.length < 3)}
                >
                  {saving ? 'Saving…' : editingZone ? 'Save changes' : 'Save zone'}
                </button>
                {drawing && draft.length > 0 && (
                  <button type="button" className="ghost-button" onClick={() => setDraft((current) => current.slice(0, -1))}>
                    Undo corner
                  </button>
                )}
                <button type="button" className="ghost-button" disabled={saving} onClick={cancelEditing}>
                  Cancel
                </button>
              </div>
            </form>
          )}

          {editingZone?.mode === 'redraw' && drawing && (
            <p className="card-note">Redrawing “{editingZone.name}”. Save the new outline to replace it.</p>
          )}

          {loading
            ? <p className="card-note">Loading your zones…</p>
            : zoneState.loaded && zones.length === 0
              ? <p className="card-note">No saved zones yet. Draw one on the map to get started.</p>
              : zoneState.loaded && (
                <ul className="row-list water-zone-list">
                  {zones.map((zone) => (
                    <li className="row water-zone-row" key={zone.id}>
                      <span>
                        <strong>{zone.name}</strong>
                        <small>{zone.corners.length} corners</small>
                      </span>
                      <div className="water-zone-actions">
                        <button type="button" className="ghost-button" onClick={() => onShowZone(zone)}>Show</button>
                        <button type="button" className="ghost-button" onClick={() => startRenaming(zone)}>Rename</button>
                        <button type="button" className="ghost-button" onClick={() => startDrawing(zone)}>Redraw</button>
                        <button type="button" className="ghost-button is-danger" onClick={() => deleteZone(zone)}>Delete</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
          {zoneState.loaded && zones.length > 0 && activityZone && (
            <div className="water-zone-activity-picker">
              <label htmlFor="water-zone-activity-choice">Activity for</label>
              <select
                id="water-zone-activity-choice"
                value={activityZone.id}
                onChange={(event) => setActivityZoneId(Number(event.target.value))}
              >
                {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
              </select>
              <WaterZoneActivity key={activityZone.id} zoneId={activityZone.id} onShowVessel={onShowVessel} />
            </div>
          )}
        </>
      ) : (
        <div className="water-zone-login">
          <p className="card-note">Log in to save zones to your account.</p>
          <button type="button" className="ghost-button" onClick={openLogin}>Log in</button>
        </div>
      )}
      {error && <p className="water-inline-error" role="alert">{error}</p>}
    </article>
  )
}

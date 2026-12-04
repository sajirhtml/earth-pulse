import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flyTo, useMap, useViewport } from '../../shared/map/mapContext'
import { useReportStatus, useSelection } from '../../shared/layers/layerContext'
import Hud from '../../shared/layers/Hud'
import AircraftMap from './AircraftMap'
import TelemetryHud from './components/TelemetryHud'
import AlertCard from './components/AlertCard'
import GaugeCard from './components/GaugeCard'
import AircraftDetails from './components/AircraftDetails'
import { DEMO_AIRCRAFT, deriveAlert, fetchAircraft, nearestAircraft } from './aircraft'
import './air.css'

/**
 * The Air layer: live aircraft from OpenSky.
 * Mounted only while the Air toggle is on. Whatever it returns goes in the side panel.
 */
export default function AirLayer() {
  const map = useMap()
  const viewport = useViewport()
  const { selectedId, isFree, select } = useSelection()
  const [feed, setFeed] = useState({
    viewport: null,
    aircraft: DEMO_AIRCRAFT,
    state: 'demo',
    updatedAt: null,
    message: '',
  })
  const { aircraft } = feed

  // Latest values for use inside async callbacks.
  const latest = useRef({ selectedId, isFree, aircraft })
  useEffect(() => {
    latest.current = { selectedId, isFree, aircraft }
  })

  // Auto-select when nothing is selected, or when our selected aircraft has left the view.
  const reconcileSelection = useCallback(
    (list, center) => {
      const { selectedId: current, isFree: free } = latest.current
      const missing = current && !list.some((item) => item.icao24 === current)
      if (free || missing) select(nearestAircraft(list, [center.lng, center.lat])?.icao24 ?? null)
    },
    [select],
  )

  useEffect(() => {
    if (latest.current.isFree) select(DEMO_AIRCRAFT[0].icao24)
  }, [select])

  // Refetch whenever the view changes. Changing the view again aborts the previous request.
  useEffect(() => {
    if (!viewport) return
    const controller = new AbortController()
    fetchAircraft(viewport.bounds, controller.signal)
      .then((list) => {
        setFeed({ viewport, aircraft: list, state: 'live', updatedAt: new Date(), message: '' })
        reconcileSelection(list, viewport.center)
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setFeed((previous) => ({
          ...previous,
          viewport,
          state: 'demo',
          message: 'Live air feed unavailable, showing demo traffic',
        }))
        reconcileSelection(latest.current.aircraft, viewport.center)
      })
    return () => controller.abort()
  }, [viewport, reconcileSelection])

  const isLoading = viewport != null && feed.viewport !== viewport
  useReportStatus({ state: isLoading ? 'loading' : feed.state, updatedAt: feed.updatedAt, message: feed.message })

  const selected = useMemo(() => aircraft.find((item) => item.icao24 === selectedId) ?? null, [aircraft, selectedId])
  const alert = useMemo(() => deriveAlert(aircraft, selected), [aircraft, selected])

  const showOnGlobe = (target) => {
    select(target.icao24)
    flyTo(map, [target.longitude, target.latitude])
  }

  return (
    <>
      <AircraftMap aircraft={aircraft} selected={selected} onSelect={select} />
      {selected && (
        <Hud>
          <TelemetryHud aircraft={selected} />
        </Hud>
      )}
      <AlertCard alert={alert} count={aircraft.length} onShow={showOnGlobe} />
      <GaugeCard aircraft={aircraft} />
      <AircraftDetails aircraft={selected} />
    </>
  )
}

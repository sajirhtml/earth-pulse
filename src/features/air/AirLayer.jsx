import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flyTo, useMap, useViewport } from '../../shared/map/mapContext'
import { useReportStatus, useSelection } from '../../shared/layers/layerContext'
import Hud from '../../shared/layers/Hud'
import AircraftMap from './AircraftMap'
import TelemetryHud from './components/TelemetryHud'
import AlertCard from './components/AlertCard'
import GaugeCard from './components/GaugeCard'
import AircraftDetails from './components/AircraftDetails'
import { DEMO_AIRCRAFT, deriveAlert, fetchAircraft, nearestAircraft, queryCovers, viewQuery } from './aircraft'
import './air.css'

const REFRESH_MS = 15000
const MIN_GAP_MS = 2000

/**
 * The Air layer: live aircraft from the adsb.fi / adsb.lol ADS-B feeds.
 * Mounted only while the Air toggle is on. Whatever it returns goes in the side panel.
 */
export default function AirLayer() {
  const map = useMap()
  const viewport = useViewport()
  const { selectedId, isFree, select } = useSelection()
  const [feed, setFeed] = useState({
    viewport: null,
    aircraft: DEMO_AIRCRAFT,
    source: null,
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

  // The last successful query and when it answered, and when the last request started.
  const lastAnswer = useRef(null)
  const lastRequestAt = useRef(0)

  // Fetch for the current view, then refresh every REFRESH_MS while the tab is visible.
  // A view the last answer already covers reuses it until it goes stale. Requests are at
  // least MIN_GAP_MS apart. Changing the view again cancels the pending or running request.
  useEffect(() => {
    if (!viewport) return
    const query = viewQuery(viewport)
    let active = true
    let controller = null
    let timer = null

    const schedule = (delay) => {
      if (active) timer = setTimeout(request, delay)
    }

    function request() {
      if (document.hidden) return schedule(REFRESH_MS)
      lastRequestAt.current = Date.now()
      controller = new AbortController()
      fetchAircraft(query, controller.signal)
        .then(({ aircraft: list, source }) => {
          if (!active) return
          lastAnswer.current = { query, at: Date.now() }
          setFeed({ viewport, aircraft: list, source, state: 'live', updatedAt: new Date(), message: '' })
          reconcileSelection(list, viewport.center)
          schedule(REFRESH_MS)
        })
        .catch((error) => {
          if (!active || error.name === 'AbortError') return
          setFeed((previous) => ({
            ...previous,
            viewport,
            state: 'demo',
            message: 'Live air feed unavailable, showing demo traffic',
          }))
          reconcileSelection(latest.current.aircraft, viewport.center)
          schedule(REFRESH_MS)
        })
    }

    const previous = lastAnswer.current
    const age = previous ? Date.now() - previous.at : Infinity
    if (age < REFRESH_MS && queryCovers(previous.query, query)) {
      // Deferred so the state update happens outside the effect body.
      timer = setTimeout(() => {
        setFeed((current) => ({ ...current, viewport }))
        reconcileSelection(latest.current.aircraft, viewport.center)
        schedule(REFRESH_MS - age)
      }, 0)
    } else {
      schedule(Math.max(0, MIN_GAP_MS - (Date.now() - lastRequestAt.current)))
    }

    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
    }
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
      <AircraftDetails aircraft={selected} source={feed.source} live={feed.state === 'live'} />
    </>
  )
}

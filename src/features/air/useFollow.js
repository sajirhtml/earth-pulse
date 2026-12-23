import { useEffect, useState } from 'react'
import { prefersReducedMotion } from '../../shared/map/mapContext'
import { DEMO_AIRCRAFT, distanceMeters, fetchOneAircraft } from './aircraft'
import { showGlobeOnPhones } from './showGlobeOnPhones'
import { extendTrail } from './trail'
import { aimAt, flyToAircraft } from './useGlide'

const FOLLOW_MS = 5000
const CAMERA_MS = 1000
const FIRST_UPDATE_MS = 2000 // lets the fly-to finish first
const FOLLOW_ZOOM = 9 // close enough that the trail shows within half a minute

/**
 * Following one aircraft: asks where it is every few seconds, keeps its trail and keeps
 * the map centred on it. Ends when the user presses Stop, drags the map or selects
 * something else.
 *
 * followed is null, or { icao24, aircraft, trail, signal }, where signal is
 * 'ok', 'lost' (not broadcasting), 'offline' (can't reach the feed) or 'demo'.
 */
export default function useFollow(map, selectedId, select) {
  const [followed, setFollowed] = useState(null)
  if (followed && selectedId !== followed.icao24) setFollowed(null)

  const icao24 = followed?.icao24 ?? null
  const isDemo = followed?.signal === 'demo'
  const aircraft = followed?.aircraft ?? null

  useEffect(() => {
    if (!icao24 || isDemo) return
    const controller = new AbortController()
    let timer = null
    const update = (change) =>
      setFollowed((current) => (current?.icao24 === icao24 ? { ...current, ...change(current) } : current))

    async function poll() {
      if (!document.hidden) {
        try {
          const { aircraft: [found] } = await fetchOneAircraft(icao24, controller.signal)
          update((current) =>
            found
              ? { aircraft: found, trail: extendTrail(current.trail, found), signal: 'ok' }
              : { signal: 'lost' },
          )
        } catch {
          if (!controller.signal.aborted) update(() => ({ signal: 'offline' }))
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, FOLLOW_MS)
    }

    timer = setTimeout(poll, FIRST_UPDATE_MS)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [icao24, isDemo])

  // Keep the aircraft in the middle: with every report the camera moves to where it will be by the
  // time the camera gets there. Skipped while the map is already moving (flying there, or the user
  // zooming), and the next report catches up.
  useEffect(() => {
    if (!aircraft || map.isMoving()) return
    const target = aimAt(aircraft, CAMERA_MS)
    if (distanceMeters(map.getCenter().toArray(), target) < 1) return // it's parked there
    map.easeTo({ center: target, duration: prefersReducedMotion() ? 0 : CAMERA_MS })
  }, [map, aircraft])

  // Dragging the map means the user wants to look somewhere else.
  useEffect(() => {
    if (!icao24) return
    const stopOnDrag = () => setFollowed(null)
    map.on('dragstart', stopOnDrag)
    return () => map.off('dragstart', stopOnDrag)
  }, [map, icao24])

  const follow = (target) => {
    select(target.icao24)
    setFollowed({
      icao24: target.icao24,
      aircraft: target,
      trail: extendTrail([], target),
      signal: DEMO_AIRCRAFT.includes(target) ? 'demo' : 'ok',
    })
    flyToAircraft(map, target, FOLLOW_ZOOM)
    showGlobeOnPhones({ smooth: true })
  }

  return { followed, follow, stopFollowing: () => setFollowed(null) }
}

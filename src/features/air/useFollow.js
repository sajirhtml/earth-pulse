import { useEffect, useState } from 'react'
import { flyTo, prefersReducedMotion } from '../../shared/map/mapContext'
import { DEMO_AIRCRAFT, fetchOneAircraft } from './aircraft'
import { extendTrail } from './trail'

const FOLLOW_MS = 5000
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
  const longitude = followed?.aircraft.longitude
  const latitude = followed?.aircraft.latitude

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

  // Keep the aircraft in the middle. Skipped while the map is already moving (flying
  // there, or the user zooming), and the next position catches up.
  useEffect(() => {
    if (longitude == null || map.isMoving()) return
    map.easeTo({ center: [longitude, latitude], duration: prefersReducedMotion() ? 0 : 1000 })
  }, [map, longitude, latitude])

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
    flyTo(map, [target.longitude, target.latitude], FOLLOW_ZOOM)
    // On phones the globe is above the panel, so bring it back into view.
    if (window.matchMedia('(max-width: 900px)').matches) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    }
  }

  return { followed, follow, stopFollowing: () => setFollowed(null) }
}

import { useEffect, useRef, useState } from 'react'
import { flyTo, prefersReducedMotion, useMap, useViewport } from '../../shared/map/mapContext'
import { drawnAt, msToNextStep, nextGlide, placeAt } from './glide'

const FLIGHT_MS = 1800 // how long the shared flyTo() takes

// At zoom 0 the equator, 40,075 km, is 512 pixels long. Every zoom level doubles that.
const metresPerPixel = (map) =>
  (40075017 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom())

/**
 * The same aircraft, but each where it should be by now instead of where it was last reported
 * (glide.js). They move on in steps too small to see. With reduced motion they wait for the next report.
 */
export default function useGlide(aircraft) {
  const map = useMap()
  const viewport = useViewport()
  const [still] = useState(prefersReducedMotion)
  const [drawn, setDrawn] = useState(aircraft)
  const glides = useRef([])

  // Starts again with every report, and with every new view, which may be closer up and need smaller steps.
  useEffect(() => {
    if (still) return
    const known = new Map(glides.current.map((glide) => [glide.report.icao24, glide]))
    const start = Date.now()
    glides.current = aircraft.map((report) => nextGlide(known.get(report.icao24), report, start))

    let timer = null
    const step = () => {
      const now = Date.now()
      setDrawn(glides.current.map((glide) => drawnAt(glide, now)))
      const wait = msToNextStep(glides.current, now, metresPerPixel(map))
      if (wait < Infinity) timer = setTimeout(step, wait)
    }
    timer = setTimeout(step, 0)
    return () => clearTimeout(timer)
  }, [map, aircraft, viewport, still])

  return still ? aircraft : drawn
}

/** For the cards, because what the map shows then isn't what was reported. */
export const estimateNote = () =>
  prefersReducedMotion() ? '' : 'Between two reports, the map shows where it should be by now.'

/** Where the map will draw an aircraft in `ms` milliseconds, to point the camera at. */
export const aimAt = (aircraft, ms) =>
  prefersReducedMotion() ? [aircraft.longitude, aircraft.latitude] : placeAt(aircraft, Date.now() + ms)

/** Fly to an aircraft, or rather to where it will be when the camera gets there. */
export const flyToAircraft = (map, aircraft, minZoom) => flyTo(map, aimAt(aircraft, FLIGHT_MS), minZoom)

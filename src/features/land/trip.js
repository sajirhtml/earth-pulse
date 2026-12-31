// Recording a trip: which positions to keep.
import { distanceMetres } from './location.js'

export const MAX_TRIPS = 100 // the server's limit too (tripsController.js)
export const MAX_TRIP_POINTS = 2000 // the server's limit too
const MIN_STEP_METRES = 10
const MAX_ACCURACY_METRES = 50

/** Whether a position from useLocation is precise enough to be part of a trip. */
export const isPrecise = (position) =>
  Boolean(position?.lngLat) && position.measuredAccuracy <= MAX_ACCURACY_METRES

/**
 * The path with this [lng, lat] added, or the same path if it's too close to the last one.
 * A full path drops every second point, so a long trip keeps its beginning.
 */
export function addTripPoint(path, point) {
  if (path.length && distanceMetres(path[path.length - 1], point) < MIN_STEP_METRES) return path
  const kept =
    path.length < MAX_TRIP_POINTS ? path : path.filter((_, i) => i % 2 === 0 || i === path.length - 1)
  return [...kept, point]
}

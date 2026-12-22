// Turning recorded positions into flights that can be replayed. No React or network here.
import { timeRange } from './time.js'

const GAP_MS = 10 * 60 * 1000 // longer than this without a position means a new flight

/**
 * Groups positions (oldest first, as the server sends them) into flights, newest first.
 * Times become milliseconds. Past the date line, longitudes count on beyond 180° so a
 * line between two positions takes the short way.
 */
export function splitFlights(points) {
  const flights = []
  let previous = null
  for (const point of points) {
    const at = Date.parse(point.at)
    if (!previous || at - previous.at > GAP_MS) {
      flights.push([])
      previous = null
    }
    let { longitude } = point
    if (previous) longitude += Math.round((previous.longitude - longitude) / 360) * 360
    previous = { ...point, at, longitude }
    flights.at(-1).push(previous)
  }
  // One position on its own gives nothing to replay.
  return flights.filter((flight) => flight.length > 1).reverse()
}

/** Where the aircraft was at `time`, estimated between the two positions around it. */
export function positionAt(flight, time) {
  const next = flight.findIndex((point) => point.at >= time)
  if (next === 0) return flight[0]
  if (next === -1) return flight.at(-1)
  const from = flight[next - 1]
  const to = flight[next]
  const share = (time - from.at) / (to.at - from.at)
  const between = (a, b) => (a == null || b == null ? (a ?? b) : a + (b - a) * share)
  return {
    ...from,
    at: time,
    longitude: between(from.longitude, to.longitude),
    latitude: between(from.latitude, to.latitude),
    altitude: between(from.altitude, to.altitude),
    speed: between(from.speed, to.speed),
  }
}

/** "Today 14:05 – 17:12" */
export const flightLabel = (flight, now) => timeRange(flight[0].at, flight.at(-1).at, now)

/** [[west, south], [east, north]] around the whole flight. */
export function boundsOf(flight) {
  const longitudes = flight.map((point) => point.longitude)
  const latitudes = flight.map((point) => point.latitude)
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ]
}

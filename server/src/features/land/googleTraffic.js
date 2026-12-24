// Fetches road traffic from Google Directions API (traffic_model=best_guess) and stores it in MySQL (XAMPP).
// This keeps traffic data internal to our DB while using Google as the live source when a key is configured.
import { prisma } from '../../db.js'

const REFRESH_MS = 2 * 60 * 1000 // refresh at most every 2 minutes
const REQUEST_TIMEOUT_MS = 10000
let lastRefreshAt = 0
let refreshInFlight = null

export function hasGoogleTrafficKey() {
  return Boolean(process.env.GOOGLE_MAPS_API_KEY)
}

function toLatLng([lng, lat]) {
  return `${lat},${lng}`
}

function statusFromRatio(ratio) {
  if (ratio >= 0.75) return 'free'
  if (ratio >= 0.55) return 'moderate'
  if (ratio >= 0.35) return 'heavy'
  return 'congested'
}

function round1(n) {
  return Math.round(n * 10) / 10
}

async function fetchDirection(segment) {
  const coords = Array.isArray(segment.coordinates) ? segment.coordinates : []
  if (coords.length < 2) return null
  const origin = toLatLng(coords[0])
  const destination = toLatLng(coords[coords.length - 1])
  // Use a few middle points as waypoints to follow the corridor (Google allows up to 25 total).
  const middle = coords.slice(1, -1)
  const step = Math.max(1, Math.ceil(middle.length / 8))
  const waypoints = middle.filter((_, i) => i % step === 0).slice(0, 8).map(toLatLng)

  const params = new URLSearchParams({
    origin,
    destination,
    departure_time: 'now',
    traffic_model: 'best_guess',
    key: process.env.GOOGLE_MAPS_API_KEY,
  })
  if (waypoints.length) params.set('waypoints', waypoints.join('|'))

  const url = `https://maps.googleapis.com/maps/api/directions/json?${params}`
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`Google Directions returned ${response.status}`)
  const data = await response.json()
  if (data.status !== 'OK' || !data.routes?.[0]?.legs?.length) {
    throw new Error(`Google Directions status ${data.status || 'UNKNOWN'}`)
  }

  const legs = data.routes[0].legs
  const distanceM = legs.reduce((sum, leg) => sum + (leg.distance?.value || 0), 0)
  const durationS = legs.reduce((sum, leg) => sum + (leg.duration?.value || 0), 0)
  const trafficS = legs.reduce((sum, leg) => sum + ((leg.duration_in_traffic?.value || leg.duration?.value || 0)), 0)
  if (!distanceM || !durationS || !trafficS) return null

  const freeFlowKmh = (distanceM / 1000) / (durationS / 3600)
  const speedKmh = (distanceM / 1000) / (trafficS / 3600)
  const ratio = freeFlowKmh > 0 ? Math.min(1, Math.max(0, speedKmh / freeFlowKmh)) : 0

  return {
    status: statusFromRatio(ratio),
    speedKmh: round1(speedKmh),
    freeFlowKmh: round1(freeFlowKmh),
  }
}

async function refreshFromGoogle() {
  const segments = await prisma.landRoadSegment.findMany({ orderBy: { id: 'asc' } })
  if (segments.length === 0) return { updated: 0, total: 0 }

  let updated = 0
  for (const segment of segments) {
    try {
      const next = await fetchDirection(segment)
      if (!next) continue
      await prisma.landRoadSegment.update({
        where: { id: segment.id },
        data: next,
      })
      updated += 1
    } catch (error) {
      // Keep last stored value in DB if Google fails for this segment.
      console.warn(`Google traffic update failed for "${segment.name}": ${error.message}`)
    }
  }
  return { updated, total: segments.length }
}

export async function maybeRefreshTrafficFromGoogle({ force = false } = {}) {
  if (!hasGoogleTrafficKey()) return { skipped: true, reason: 'no-key' }

  const now = Date.now()
  if (!force && now - lastRefreshAt < REFRESH_MS) {
    return { skipped: true, reason: 'fresh' }
  }
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    try {
      const result = await refreshFromGoogle()
      lastRefreshAt = Date.now()
      return { skipped: false, ...result }
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

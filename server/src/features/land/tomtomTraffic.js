// Fetches real-time road traffic from TomTom (free API key) and stores it in MySQL (XAMPP).
// Uses TomTom Routing API (traffic=true) per stored road corridor to compute live vs free-flow speed.
import { prisma } from '../../db.js'

const REFRESH_MS = 10 * 60 * 1000 // refresh at most every 10 minutes (protect free quota)
export const MAX_DAILY_TOMTOM_REQUESTS = 2000
const REQUEST_TIMEOUT_MS = 10000
let lastRefreshAt = 0
let refreshInFlight = null

export function hasTomTomKey() {
  return Boolean(process.env.TOMTOM_KEY)
}

function toLatLon([lng, lat]) {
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

export function createDailyTomTomBudget(limit = MAX_DAILY_TOMTOM_REQUESTS) {
  let day = ''
  let requests = 0
  return (now = new Date()) => {
    const currentDay = now.toISOString().slice(0, 10)
    if (day !== currentDay) {
      day = currentDay
      requests = 0
    }
    if (requests >= limit) return false
    requests += 1
    return true
  }
}

// One daily limit for everything that asks TomTom: the road speeds here and the routes in routeController.js.
export const reserveTomTomRequest = createDailyTomTomBudget()

async function fetchRouteTraffic(segment) {
  const coords = Array.isArray(segment.coordinates) ? segment.coordinates : []
  if (coords.length < 2) return null
  const origin = toLatLon(coords[0])
  const destination = toLatLon(coords[coords.length - 1])

  const params = new URLSearchParams({
    key: process.env.TOMTOM_KEY,
    traffic: 'true',
    departAt: 'now',
    travelMode: 'car',
  })
  const url = `https://api.tomtom.com/routing/1/calculateRoute/${origin}:${destination}/json?${params}`
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`TomTom routing returned ${response.status}`)
  const data = await response.json()
  const summary = data.routes?.[0]?.summary
  if (!summary) throw new Error('TomTom routing missing summary')

  const distanceM = Number(summary.lengthInMeters)
  const trafficTimeS = Number(summary.travelTimeInSeconds)
  const delayS = Number(summary.trafficDelayInSeconds || 0)
  const freeFlowTimeS = Math.max(1, trafficTimeS - delayS)
  if (!Number.isFinite(distanceM) || distanceM <= 0 || !Number.isFinite(trafficTimeS) || trafficTimeS <= 0) return null

  // TomTom's routed distance and time describe the actual drivable corridor.
  // Clamp speeds to a realistic urban road range so short segments stay sensible.
  const clampSpeed = (v) => Math.min(90, Math.max(3, v))
  const speedKmh = clampSpeed((distanceM / 1000) / (trafficTimeS / 3600))
  const freeFlowKmh = clampSpeed(Math.max(speedKmh, (distanceM / 1000) / (freeFlowTimeS / 3600)))

  const ratio = freeFlowKmh > 0 ? Math.min(1, Math.max(0, speedKmh / freeFlowKmh)) : 0

  return {
    status: statusFromRatio(ratio),
    speedKmh: round1(speedKmh),
    freeFlowKmh: round1(freeFlowKmh),
  }
}

async function refreshFromTomTom() {
  const segments = await prisma.landRoadSegment.findMany({ orderBy: { id: 'asc' } })
  if (segments.length === 0) return { updated: 0, total: 0 }

  let updated = 0
  for (const segment of segments) {
    if (!Array.isArray(segment.coordinates) || segment.coordinates.length < 2) continue
    if (!reserveTomTomRequest()) {
      return { updated, total: segments.length, quotaLimited: true }
    }
    try {
      const next = await fetchRouteTraffic(segment)
      if (!next) continue
      await prisma.landRoadSegment.update({
        where: { id: segment.id },
        data: next,
      })
      updated += 1
    } catch (error) {
      // Keep last stored value in DB if TomTom fails for this segment.
      console.warn(`TomTom traffic update failed for "${segment.name}": ${error.message}`)
    }
  }
  return { updated, total: segments.length, quotaLimited: false }
}

export async function maybeRefreshTrafficFromTomTom({ force = false } = {}) {
  if (!hasTomTomKey()) return { skipped: true, reason: 'no-key' }

  const now = Date.now()
  if (!force && now - lastRefreshAt < REFRESH_MS) {
    return { skipped: true, reason: 'fresh' }
  }
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    try {
      const result = await refreshFromTomTom()
      lastRefreshAt = Date.now()
      return result.quotaLimited
        ? { skipped: true, reason: 'daily-limit', ...result }
        : { skipped: false, ...result }
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

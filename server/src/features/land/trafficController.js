// Internal API handlers for Land road traffic flow and incidents (backed by MySQL via Prisma).
// Real-time traffic is refreshed from a free API key provider (TomTom preferred) and stored in MySQL/XAMPP.
// If no key is configured, the stored DB values are served.
import { prisma } from '../../db.js'
import { hasGoogleTrafficKey, maybeRefreshTrafficFromGoogle } from './googleTraffic.js'
import { hasTomTomKey, maybeRefreshTrafficFromTomTom } from './tomtomTraffic.js'

export const INCIDENT_TYPES = ['accident', 'road_closed', 'roadworks', 'jam', 'flooding']
export const INCIDENT_SEVERITIES = ['low', 'moderate', 'high']
const TYPE_SET = new Set(INCIDENT_TYPES)
const SEVERITY_SET = new Set(INCIDENT_SEVERITIES)

export function trafficSourceStatus({ demoMode, hasProviderKey }) {
  if (demoMode) return { state: 'demo', message: 'Showing demo traffic data.' }
  if (!hasProviderKey) return { state: 'demo', message: "Live traffic isn't available right now." }
  return { state: 'live', message: '' }
}

/** Parse "minLon,minLat,maxLon,maxLat" into { west, south, east, north }, or null if invalid. */
export function parseBbox(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const parts = raw.split(',').map((part) => Number(part.trim()))
  if (parts.length !== 4 || !parts.every(Number.isFinite)) return null
  const [west, south, east, north] = parts
  if (west < -180 || east > 180 || south < -90 || north > 90) return null
  if (west >= east || south >= north) return null
  return { west, south, east, north }
}

/** Check if any coordinate in a LineString falls within `bbox`. */
export function segmentInBbox(coordinates, bbox) {
  if (!bbox) return true
  if (!Array.isArray(coordinates)) return false
  return coordinates.some(
    (point) =>
      Array.isArray(point) &&
      point.length >= 2 &&
      point[0] >= bbox.west &&
      point[0] <= bbox.east &&
      point[1] >= bbox.south &&
      point[1] <= bbox.north,
  )
}

/** Parse comma-separated incident types, keeping only known values. */
export function parseTypes(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const types = raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => TYPE_SET.has(item))
  return types.length ? [...new Set(types)] : []
}

/** Convert a LandRoadSegment row into a GeoJSON LineString Feature. */
export function toSegmentFeature(segment) {
  const ratio = segment.freeFlowKmh > 0 ? Math.min(1, Math.max(0, segment.speedKmh / segment.freeFlowKmh)) : 0
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: segment.coordinates,
    },
    properties: {
      id: segment.id,
      name: segment.name,
      status: segment.status,
      speedKmh: segment.speedKmh,
      freeFlowKmh: segment.freeFlowKmh,
      ratio: Number(ratio.toFixed(2)),
      updatedAt: segment.updatedAt instanceof Date ? segment.updatedAt.toISOString() : segment.updatedAt,
    },
  }
}

/** Validate body for creating a new traffic incident. */
export function validateIncidentInput(body) {
  const type = typeof body?.type === 'string' ? body.type.trim().toLowerCase() : ''
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const description = typeof body?.description === 'string' ? body.description.trim() : ''
  const roadName = typeof body?.roadName === 'string' ? body.roadName.trim() : ''
  const severity = typeof body?.severity === 'string' ? body.severity.trim().toLowerCase() : 'moderate'
  const latitude = Number(body?.latitude)
  const longitude = Number(body?.longitude)

  if (!TYPE_SET.has(type)) return { error: 'Choose a valid incident type' }
  if (!title || title.length > 100) return { error: 'Give the incident a title of up to 100 characters' }
  if (description.length > 500) return { error: 'Description can be up to 500 characters' }
  if (roadName.length > 100) return { error: 'Road name can be up to 100 characters' }
  if (!SEVERITY_SET.has(severity)) return { error: 'Choose a valid severity level' }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { error: 'Latitude must be between -90 and 90' }
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { error: 'Longitude must be between -180 and 180' }
  }

  return {
    data: { type, title, description, roadName, severity, latitude, longitude },
  }
}

export function createTrafficHandlers(db = prisma) {
  async function listTraffic(req, res) {
    const bbox = req.query.bbox ? parseBbox(req.query.bbox) : null
    if (req.query.bbox && !bbox) {
      return res.status(400).json({ error: 'Invalid bbox format. Use minLon,minLat,maxLon,maxLat' })
    }

    // Refresh traffic from a real-time provider (and store into MySQL) when configured.
    // TomTom is preferred (free key). In DEMO_TRAFFIC=true mode, keep the curated demo
    // congestion levels in MySQL; set DEMO_TRAFFIC=false to use live TomTom data.
    // Never fail the request; fall back to stored DB values.
    if (process.env.DEMO_TRAFFIC !== 'true') {
      try {
        const tomtom = await maybeRefreshTrafficFromTomTom()
        if (tomtom?.skipped && tomtom.reason === 'no-key') {
          await maybeRefreshTrafficFromGoogle()
        }
      } catch (error) {
        console.warn(`Traffic refresh skipped: ${error.message}`)
      }
    }

    const segments = await db.landRoadSegment.findMany({ orderBy: { id: 'asc' } })
    const features = segments
      .filter((segment) => segmentInBbox(segment.coordinates, bbox))
      .map(toSegmentFeature)
    const { state, message } = trafficSourceStatus({
      demoMode: process.env.DEMO_TRAFFIC === 'true',
      hasProviderKey: hasTomTomKey() || hasGoogleTrafficKey(),
    })

    res.json({
      type: 'FeatureCollection',
      features,
      state,
      message,
      updatedAt: new Date().toISOString(),
    })
  }

  async function listIncidents(req, res) {
    const bbox = req.query.bbox ? parseBbox(req.query.bbox) : null
    if (req.query.bbox && !bbox) {
      return res.status(400).json({ error: 'Invalid bbox format. Use minLon,minLat,maxLon,maxLat' })
    }

    const types = req.query.types != null ? parseTypes(req.query.types) : null
    if (Array.isArray(types) && types.length === 0) {
      return res.json({ incidents: [], count: 0 })
    }

    const where = { active: true }
    if (types) where.type = { in: types }
    if (bbox) {
      where.latitude = { gte: bbox.south, lte: bbox.north }
      where.longitude = { gte: bbox.west, lte: bbox.east }
    }

    const rows = await db.landTrafficIncident.findMany({
      where,
      orderBy: { reportedAt: 'desc' },
      select: {
        id: true,
        userId: true,
        type: true,
        title: true,
        description: true,
        severity: true,
        roadName: true,
        latitude: true,
        longitude: true,
        reportedAt: true,
      },
    })

    res.json({ incidents: rows, count: rows.length })
  }

  /** Past (cleared) incidents from MySQL, newest first. Defaults to accident history. */
  async function listIncidentHistory(req, res) {
    const requestedType =
      typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : 'accident'
    const where = { active: false }
    if (requestedType && requestedType !== 'all') {
      if (!TYPE_SET.has(requestedType)) {
        return res.status(400).json({ error: 'Choose a valid incident type' })
      }
      where.type = requestedType
    }

    const parsedLimit = Number(req.query.limit)
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(100, Math.floor(parsedLimit)) : 50

    const rows = await db.landTrafficIncident.findMany({
      where,
      orderBy: { reportedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        userId: true,
        type: true,
        title: true,
        description: true,
        severity: true,
        roadName: true,
        latitude: true,
        longitude: true,
        active: true,
        reportedAt: true,
        resolvedAt: true,
        user: { select: { name: true } },
      },
    })

    const incidents = rows.map(({ user, ...row }) => ({
      ...row,
      status: 'cleared',
      reporterName: user?.name ?? 'Anonymous',
    }))
    res.json({ incidents, count: incidents.length })
  }

  async function createIncident(req, res) {
    const { data, error } = validateIncidentInput(req.body)
    if (error) return res.status(400).json({ error })

    // Owner comes strictly from the authenticated login cookie.
    const incident = await db.landTrafficIncident.create({
      data: {
        ...data,
        userId: req.user.id,
        active: true,
      },
      select: {
        id: true,
        userId: true,
        type: true,
        title: true,
        description: true,
        severity: true,
        roadName: true,
        latitude: true,
        longitude: true,
        reportedAt: true,
      },
    })
    res.status(201).json({ incident })
  }

  async function deleteIncident(req, res) {
    if (!/^\d{1,9}$/.test(req.params.id)) {
      return res.status(404).json({ error: 'No such incident' })
    }
    const id = Number(req.params.id)
    const existing = await db.landTrafficIncident.findUnique({
      where: { id },
      select: { id: true, userId: true },
    })
    if (!existing) return res.status(404).json({ error: 'No such incident' })

    if (req.user.role !== 'ADMIN' && existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'You can only remove incidents you reported' })
    }

    // Keep cleared incidents in MySQL so they remain available in the accident history.
    await db.landTrafficIncident.update({
      where: { id },
      data: { active: false, resolvedAt: new Date() },
    })
    res.sendStatus(204)
  }

  return { listTraffic, listIncidents, listIncidentHistory, createIncident, deleteIncident }
}

const handlers = createTrafficHandlers()
export const { listTraffic, listIncidents, listIncidentHistory, createIncident, deleteIncident } = handlers

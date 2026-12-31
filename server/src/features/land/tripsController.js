// Recorded trips handlers for Land Module 3 (/api/land/trips).
import { prisma } from '../../db.js'
import { parseNumericId, pathDistanceMetres, validCoords } from './geo.js'

const MAX_TRIPS_PER_USER = 100
const MAX_POINTS = 2000
const MAX_PATH_BYTES = 100 * 1024

export function validateTripInput(body) {
  const startedAt = new Date(body?.startedAt)
  const endedAt = new Date(body?.endedAt)
  if (Number.isNaN(startedAt.getTime()) || Number.isNaN(endedAt.getTime())) {
    return { error: 'Give valid start and end times for the trip' }
  }
  if (endedAt <= startedAt) {
    return { error: 'Trip end time must be after start time' }
  }

  const rawPath = body?.path
  if (!Array.isArray(rawPath) || rawPath.length < 2 || rawPath.length > MAX_POINTS) {
    return { error: `A trip path needs between 2 and ${MAX_POINTS} points` }
  }

  const path = []
  for (const pt of rawPath) {
    if (!Array.isArray(pt) || pt.length < 2) {
      return { error: 'Each trip point must be [longitude, latitude]' }
    }
    const lng = Number(pt[0])
    const lat = Number(pt[1])
    if (!validCoords(lat, lng)) {
      return { error: 'Trip contains invalid coordinates' }
    }
    path.push([Number(lng.toFixed(6)), Number(lat.toFixed(6))])
  }

  const pathJson = JSON.stringify(path)
  if (Buffer.byteLength(pathJson, 'utf8') > MAX_PATH_BYTES) {
    return { error: 'Trip path exceeds the 100 KB size limit' }
  }

  const computedDistance = pathDistanceMetres(path)
  const rawDistance = body?.distance == null ? computedDistance : Number(body.distance)
  if (!Number.isFinite(rawDistance) || rawDistance < 0) {
    return { error: 'Trip distance must be a non-negative number' }
  }

  return {
    data: {
      startedAt,
      endedAt,
      distance: Math.round(rawDistance * 10) / 10,
      path: pathJson,
    },
  }
}

export function serializeTrip(row) {
  let path = []
  try {
    const parsed = JSON.parse(row.path)
    if (Array.isArray(parsed)) path = parsed
  } catch {
    path = []
  }
  const durationSeconds = Math.max(1, Math.round((new Date(row.endedAt) - new Date(row.startedAt)) / 1000))
  const averageSpeedKmh = Number((((row.distance || 0) / 1000) / (durationSeconds / 3600)).toFixed(1))

  return {
    id: row.id,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    distance: row.distance,
    durationSeconds,
    averageSpeedKmh,
    path,
    createdAt: row.createdAt,
  }
}

export function createTripsHandlers(db = prisma) {
  async function listTrips(req, res) {
    const rows = await db.landTrip.findMany({
      where: { userId: req.user.id },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: MAX_TRIPS_PER_USER,
    })
    res.json({ trips: rows.map(serializeTrip) })
  }

  async function createTrip(req, res) {
    const { data, error } = validateTripInput(req.body)
    if (error) return res.status(400).json({ error })

    const count = await db.landTrip.count({ where: { userId: req.user.id } })
    if (count >= MAX_TRIPS_PER_USER) {
      return res.status(400).json({ error: `You can save up to ${MAX_TRIPS_PER_USER} trips` })
    }

    const trip = await db.landTrip.create({
      data: { ...data, userId: req.user.id },
    })
    res.status(201).json({ trip: serializeTrip(trip) })
  }

  async function deleteTrip(req, res) {
    const id = parseNumericId(req.params.id)
    if (!id) return res.status(404).json({ error: 'No such trip' })

    const existing = await db.landTrip.findUnique({
      where: { id },
      select: { id: true, userId: true },
    })
    if (!existing) return res.status(404).json({ error: 'No such trip' })
    if (existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own trips' })
    }

    await db.landTrip.delete({ where: { id } })
    res.sendStatus(204)
  }

  return { listTrips, createTrip, deleteTrip }
}

const handlers = createTripsHandlers()
export const { listTrips, createTrip, deleteTrip } = handlers

import { prisma } from '../../db.js'
import { idFromUrl } from '../../shared/input.js'
import { boundsFor } from './zoneGeometry.js'

const MAX_NAME_LENGTH = 40
const MAX_CORNERS = 100
const MAX_ZONES = 5
const KEEP_SAMPLE_MS = 7 * 24 * 60 * 60 * 1000
const EVENT_LIMIT = 50

const toZone = ({ id, name, corners }) => ({
  id,
  name,
  corners: JSON.parse(corners),
})

const isCorner = (corner) =>
  Array.isArray(corner)
  && corner.length === 2
  && Number.isFinite(corner[0])
  && Number.isFinite(corner[1])
  && corner[0] >= -180
  && corner[0] <= 180
  && corner[1] >= -90
  && corner[1] <= 90

function readZone(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const corners = body?.corners
  if (!name || name.length > MAX_NAME_LENGTH) {
    return { error: `Give the zone a name of up to ${MAX_NAME_LENGTH} characters` }
  }
  if (
    !Array.isArray(corners)
    || corners.length < 3
    || corners.length > MAX_CORNERS
    || !corners.every(isCorner)
    || new Set(corners.map(([longitude, latitude]) => `${longitude},${latitude}`)).size < 3
  ) {
    return { error: `A zone needs 3 to ${MAX_CORNERS} valid, distinct corners` }
  }
  try {
    boundsFor(corners)
  } catch (error) {
    return { error: error.message }
  }
  return { name, corners }
}

export async function listZones(req, res) {
  const zones = await prisma.waterZone.findMany({
    where: { userId: req.user.id },
    orderBy: { id: 'asc' },
  })
  res.json({ zones: zones.map(toZone) })
}

export async function addZone(req, res) {
  const input = readZone(req.body)
  if (input.error) return res.status(400).json({ error: input.error })

  const zoneCount = await prisma.waterZone.count({ where: { userId: req.user.id } })
  if (zoneCount >= MAX_ZONES) {
    return res.status(400).json({ error: `You can save up to ${MAX_ZONES} zones. Delete one before adding another.` })
  }

  const zone = await prisma.waterZone.create({
    data: {
      userId: req.user.id,
      name: input.name,
      corners: JSON.stringify(input.corners),
    },
  })
  res.status(201).json({ zone: toZone(zone) })
}

export async function updateZone(req, res) {
  const id = idFromUrl(req)
  if (id === null) return res.status(404).json({ error: 'No such zone' })

  const input = readZone(req.body)
  if (input.error) return res.status(400).json({ error: input.error })

  const { count } = await prisma.$transaction(async (tx) => {
    const existing = await tx.waterZone.findFirst({
      where: { id, userId: req.user.id },
      select: { corners: true, revision: true },
    })
    if (!existing) return { count: 0 }

    const corners = JSON.stringify(input.corners)
    const changed = corners !== existing.corners
    const updated = await tx.waterZone.updateMany({
      where: { id, userId: req.user.id },
      data: changed
        ? { name: input.name, corners, revision: { increment: 1 } }
        : { name: input.name, corners },
    })
    if (!updated.count) return { count: 0 }

    if (changed) {
      await Promise.all([
        tx.waterZonePresence.deleteMany({ where: { zoneId: id } }),
        tx.waterZoneTrafficSample.deleteMany({ where: { zoneId: id } }),
        tx.waterZoneEvent.deleteMany({ where: { zoneId: id } }),
      ])
    }
    return updated
  })
  if (!count) return res.status(404).json({ error: 'No such zone' })

  res.json({ zone: { id, name: input.name, corners: input.corners } })
}

export async function deleteZone(req, res) {
  const id = idFromUrl(req)
  const { count } = id === null
    ? { count: 0 }
    : await prisma.waterZone.deleteMany({ where: { id, userId: req.user.id } })
  if (!count) return res.status(404).json({ error: 'No such zone' })
  res.sendStatus(204)
}

export async function zoneTraffic(req, res) {
  const id = idFromUrl(req)
  const zone = id === null ? null : await prisma.waterZone.findFirst({ where: { id, userId: req.user.id } })
  if (!zone) return res.status(404).json({ error: 'No such zone' })

  const samples = await prisma.waterZoneTrafficSample.findMany({
    where: { zoneId: id, at: { gte: new Date(Date.now() - KEEP_SAMPLE_MS) } },
    orderBy: { at: 'asc' },
    select: { at: true, cargo: true, tanker: true, passenger: true, fishing: true, other: true, unknown: true },
  })
  res.json({ samples })
}

export async function zoneEvents(req, res) {
  const id = idFromUrl(req)
  const zone = id === null ? null : await prisma.waterZone.findFirst({ where: { id, userId: req.user.id } })
  if (!zone) return res.status(404).json({ error: 'No such zone' })

  const events = await prisma.waterZoneEvent.findMany({
    where: { zoneId: id },
    orderBy: { observedAt: 'desc' },
    take: EVENT_LIMIT,
    select: { id: true, mmsi: true, name: true, typeCode: true, event: true, observedAt: true },
  })
  res.json({ events })
}

// Samples saved zones and records observed vessel crossings. Called by the server's timer.
import { prisma } from '../../db.js'
import { notify } from '../../shared/notifications.js'
import { fetchVesselsInBounds } from './controller.js'
import { toPosition } from './positions.js'
import { boundsFor, pointInPolygon } from './zoneGeometry.js'

export const SAMPLE_INTERVAL_MS = 5 * 60 * 1000
export const SAMPLE_KEEP_MS = 7 * 24 * 60 * 60 * 1000
export const EVENT_KEEP_MS = 30 * 24 * 60 * 60 * 1000
const DUE_AFTER_MS = 4.5 * 60 * 1000
const TYPES = ['cargo', 'tanker', 'passenger', 'fishing', 'other', 'unknown']
const PRESENCE_CHUNK = 250
const EVENT_CHUNK = 500

export function vesselCategory(typeCode) {
  const code = Number(typeCode)
  if (code === 30) return 'fishing'
  if (code >= 60 && code <= 69) return 'passenger'
  if (code >= 70 && code <= 79) return 'cargo'
  if (code >= 80 && code <= 89) return 'tanker'
  if (code >= 20 && code <= 89) return 'other'
  return 'unknown'
}

function validFeatures(payload) {
  if (!Array.isArray(payload?.features)) throw new Error('AIS zone response was not a feature collection')
  return payload.features
}

function uniquePositions(features, now) {
  const positions = new Map()
  for (const feature of features) {
    const position = toPosition(feature, new Date(now))
    if (!position) continue
    const previous = positions.get(position.mmsi)
    if (!previous || position.observedAt > previous.observedAt) positions.set(position.mmsi, position)
  }
  return [...positions.values()]
}

function sampleCounts(positions, corners) {
  const counts = Object.fromEntries(TYPES.map((type) => [type, 0]))
  for (const position of positions) {
    if (!pointInPolygon([position.longitude, position.latitude], corners)) continue
    counts[vesselCategory(position.typeCode)] += 1
  }
  return counts
}

async function recordZoneAnswer(zone, features, now) {
  const corners = JSON.parse(zone.corners)
  const positions = uniquePositions(features, now)
  const counts = sampleCounts(positions, corners)
  const [previous, firstSample] = await Promise.all([
    prisma.waterZonePresence.findMany({ where: { zoneId: zone.id } }),
    prisma.waterZoneTrafficSample.findFirst({ where: { zoneId: zone.id }, select: { id: true } }),
  ])
  const previousByMmsi = new Map(previous.map((entry) => [entry.mmsi, entry]))
  const events = []
  const presence = []

  for (const position of positions) {
    const isInside = pointInPolygon([position.longitude, position.latitude], corners)
    const old = previousByMmsi.get(position.mmsi)
    if (firstSample && isInside && old && !old.inside) {
      events.push({
        zoneId: zone.id,
        mmsi: position.mmsi,
        name: position.name,
        typeCode: position.typeCode,
        event: 'ENTER',
        latitude: position.latitude,
        longitude: position.longitude,
        observedAt: position.observedAt,
      })
    } else if (firstSample && old?.inside && !isInside) {
      events.push({
        zoneId: zone.id,
        mmsi: position.mmsi,
        name: position.name,
        typeCode: position.typeCode,
        event: 'EXIT',
        latitude: position.latitude,
        longitude: position.longitude,
        observedAt: position.observedAt,
      })
    }

    // Save every ship in the answer. A ship outside the zone is needed as the old
    // baseline for a later entry; a missing ship must not become an entry by itself.
    {
      presence.push({
        zoneId: zone.id,
        mmsi: position.mmsi,
        name: position.name,
        typeCode: position.typeCode,
        latitude: position.latitude,
        longitude: position.longitude,
        inside: isInside,
        observedAt: position.observedAt,
      })
    }
  }

  // Replacing a chunk's rows is much faster than an upsert for every ship. The delete and
  // create stay in one transaction, so a failed chunk cannot leave a half-updated baseline.
  let changedSinceStart = false
  for (let start = 0; start < presence.length; start += PRESENCE_CHUNK) {
    const chunk = presence.slice(start, start + PRESENCE_CHUNK)
    const changed = await prisma.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw`
        SELECT revision FROM WaterZone WHERE id = ${zone.id} FOR UPDATE
      `
      if (!current || current.revision !== zone.revision) return true
      await tx.waterZonePresence.deleteMany({
        where: { zoneId: zone.id, mmsi: { in: chunk.map(({ mmsi }) => mmsi) } },
      })
      await tx.waterZonePresence.createMany({ data: chunk })
      return false
    })
    if (changed) {
      changedSinceStart = true
      break
    }
  }

  let eventsSaved = true
  if (!changedSinceStart) {
    for (let start = 0; start < events.length; start += EVENT_CHUNK) {
      try {
        const saved = await prisma.$transaction(async (tx) => {
          const [current] = await tx.$queryRaw`
            SELECT revision FROM WaterZone WHERE id = ${zone.id} FOR UPDATE
          `
          if (!current || current.revision !== zone.revision) return false
          await tx.waterZoneEvent.createMany({ data: events.slice(start, start + EVENT_CHUNK) })
          return true
        })
        if (!saved) {
          changedSinceStart = true
          break
        }
      } catch (error) {
        eventsSaved = false
        console.warn(`Could not save some Water zone crossing events for ${zone.id}: ${error.message}`)
        break
      }
    }
  }
  if (!changedSinceStart) {
    try {
      const saved = await prisma.$transaction(async (tx) => {
        const [current] = await tx.$queryRaw`
          SELECT revision FROM WaterZone WHERE id = ${zone.id} FOR UPDATE
        `
        if (!current || current.revision !== zone.revision) return false
        await tx.waterZoneTrafficSample.create({ data: { zoneId: zone.id, at: new Date(now), ...counts } })
        return true
      })
      if (!saved) changedSinceStart = true
    } catch (error) {
      console.warn(`Could not save Water zone traffic for ${zone.id}: ${error.message}`)
    }
  }

  const [current] = await prisma.$queryRaw`
    SELECT revision FROM WaterZone WHERE id = ${zone.id}
  `
  if (current?.revision !== zone.revision) changedSinceStart = true

  if (events.length && eventsSaved && !changedSinceStart) {
    const watched = await prisma.waterWatchlist.findMany({
      where: { userId: zone.userId, mmsi: { in: events.map((event) => event.mmsi) } },
      select: { mmsi: true },
    })
    const watchedMmsi = new Set(watched.map(({ mmsi }) => mmsi))
    for (const event of events) {
      if (!watchedMmsi.has(event.mmsi)) continue
      const action = event.event === 'ENTER' ? 'entered' : 'left'
      await notify([zone.userId], {
        module: 'water',
        title: `Watched vessel ${action} ${zone.name}`,
        body: `${event.name || 'Unknown vessel'} · MMSI ${event.mmsi}`,
        target: event.mmsi,
      })
    }
  }
}

/** Counts vessel types and records observed zone crossings for every due saved zone. */
export async function sampleWaterZones(now = Date.now()) {
  await Promise.all([
    prisma.waterZoneTrafficSample.deleteMany({ where: { at: { lt: new Date(now - SAMPLE_KEEP_MS) } } }),
    prisma.waterZoneEvent.deleteMany({ where: { observedAt: { lt: new Date(now - EVENT_KEEP_MS) } } }),
    prisma.waterZonePresence.deleteMany({ where: { observedAt: { lt: new Date(now - EVENT_KEEP_MS) } } }),
  ])

  const zones = await prisma.waterZone.findMany({
    where: { samples: { none: { at: { gt: new Date(now - DUE_AFTER_MS) } } } },
  })
  const groups = new Map()
  for (const zone of zones) {
    try {
      const bounds = boundsFor(JSON.parse(zone.corners))
      const key = bounds.map((value) => value.toFixed(3)).join(',')
      if (!groups.has(key)) groups.set(key, { bounds, zones: [] })
      groups.get(key).zones.push(zone)
    } catch (error) {
      console.warn(`Could not monitor Water zone ${zone.id}: ${error.message}`)
    }
  }

  let requested = false
  for (const { bounds, zones: matchingZones } of groups.values()) {
    try {
      if (requested) await new Promise((resolve) => setTimeout(resolve, 1100))
      requested = true
      const features = validFeatures(await fetchVesselsInBounds(bounds, { fresh: true }))
      for (const zone of matchingZones) {
        try {
          await recordZoneAnswer(zone, features, now)
        } catch (error) {
          console.warn(`Could not record Water zone ${zone.id}: ${error.message}`)
        }
      }
    } catch (error) {
      console.warn(`Could not fetch ships for Water zones ${matchingZones.map(({ id }) => id).join(',')}: ${error.message}`)
    }
  }
}

export function startWaterZoneSampler() {
  async function round() {
    try {
      await sampleWaterZones()
    } catch (error) {
      console.warn(`Could not sample Water zones: ${error.message}`)
    }
    setTimeout(round, SAMPLE_INTERVAL_MS).unref()
  }
  round()
}

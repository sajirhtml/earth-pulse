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
    if (firstSample && isInside && (!old || !old.inside)) {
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

    if (isInside || old) {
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

  const at = new Date(now)
  await prisma.$transaction(async (tx) => {
    for (const entry of presence) {
      const { zoneId, mmsi, ...data } = entry
      await tx.waterZonePresence.upsert({
        where: { zoneId_mmsi: { zoneId, mmsi } },
        create: entry,
        update: data,
      })
    }
    if (events.length) await tx.waterZoneEvent.createMany({ data: events })
    await tx.waterZoneTrafficSample.create({ data: { zoneId: zone.id, at, ...counts } })
  })

  if (events.length) {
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

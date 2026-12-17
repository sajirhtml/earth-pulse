// Air: the last answer the feeds gave for each area, saved in the AirSnapshot table.
// If both feeds stop answering, or the server has just restarted, the map is sent these
// saved positions, marked as stale, instead of an error.
import { prisma } from '../../db.js'

export const SNAPSHOT_KEEP_MS = 24 * 60 * 60 * 1000

// Only what the app reads (toAircraft in src/features/air/aircraft.js). The feeds send many
// more fields, and a busy area would otherwise come near MariaDB's default 1 MB query limit.
const FIELDS = [
  'hex', 'flight', 'r', 't', 'desc', 'lat', 'lon', 'alt_baro', 'alt_geom', 'geom_rate',
  'baro_rate', 'gs', 'track', 'true_heading', 'squawk', 'seen_pos', 'seen',
]

function trim(raw) {
  const kept = {}
  for (const field of FIELDS) {
    if (raw[field] !== undefined) kept[field] = raw[field]
  }
  return kept
}

const hasPosition = (raw) => typeof raw.lat === 'number' && typeof raw.lon === 'number'

/**
 * Saves a feed's answer for a circle [lat, lon, radius], replacing the one saved before.
 * Never throws: a database problem must not stop live aircraft reaching the map.
 */
export async function saveSnapshot([latitude, longitude, radius], { source, aircraft }) {
  const data = { source, aircraft: aircraft.filter(hasPosition).map(trim), fetchedAt: new Date() }
  try {
    await prisma.airSnapshot.upsert({
      where: { latitude_longitude_radius: { latitude, longitude, radius } },
      create: { latitude, longitude, radius, ...data },
      update: data,
    })
  } catch (error) {
    console.warn(`Could not save an aircraft snapshot: ${error.message}`)
  }
}

// Great-circle distance in nautical miles.
function distanceNm(lat1, lon1, lat2, lon2) {
  const toRad = Math.PI / 180
  const dLat = (lat2 - lat1) * toRad
  const dLon = (lon2 - lon1) * toRad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(a)))
}

/**
 * The saved answer to send for a circle [lat, lon, radius] when the feeds are down: of the
 * snapshots under a day old whose centre is inside the circle, the one with the closest
 * centre (the newest if several are as close). Views rarely match a saved area exactly.
 * Returned in the shape the live answer has, plus stale: true and fetchedAt. Each
 * aircraft's "seconds since seen" is aged by the snapshot's age, so the app's
 * "last contact" time stays true. Null if there is none.
 */
export async function savedSnapshot([latitude, longitude, radius], now = Date.now()) {
  // A degree of latitude is 60 nautical miles, so centres farther north or south can't be inside.
  const candidates = await prisma.airSnapshot.findMany({
    where: {
      latitude: { gte: latitude - radius / 60, lte: latitude + radius / 60 },
      fetchedAt: { gte: new Date(now - SNAPSHOT_KEEP_MS) },
    },
    select: { id: true, latitude: true, longitude: true, fetchedAt: true }, // not the aircraft yet
  })
  const best = candidates
    .map((row) => ({ ...row, distance: distanceNm(latitude, longitude, row.latitude, row.longitude) }))
    .filter((row) => row.distance <= radius)
    .sort((a, b) => a.distance - b.distance || b.fetchedAt - a.fetchedAt)[0]
  if (!best) return null

  const row = await prisma.airSnapshot.findUnique({ where: { id: best.id } })
  if (!row) return null // deleted in the meantime
  const ageSeconds = (now - row.fetchedAt.getTime()) / 1000
  const older = (seconds) => (typeof seconds === 'number' ? seconds + ageSeconds : seconds)
  return {
    source: row.source,
    stale: true,
    fetchedAt: row.fetchedAt,
    aircraft: row.aircraft.map((raw) => ({ ...raw, seen: older(raw.seen), seen_pos: older(raw.seen_pos) })),
  }
}

/** Deletes snapshots older than a day. Run by the recorder once a minute. */
export function deleteOldSnapshots(now = Date.now()) {
  return prisma.airSnapshot.deleteMany({ where: { fetchedAt: { lt: new Date(now - SNAPSHOT_KEEP_MS) } } })
}

// Once a minute, saves where every aircraft on anyone's watchlist is, for replaying later.
// Only watched aircraft: saving all traffic would fill the database within days.
import { prisma } from '../../db.js'
import { askFeeds } from './controller.js'
import { announceActive, deleteOldNotifications } from './notifier.js'
import { sampleTraffic } from './sampler.js'
import { deleteOldSnapshots } from './snapshots.js'

export const KEEP_MS = 7 * 24 * 60 * 60 * 1000
const RECORD_MS = 60 * 1000
const PER_REQUEST = 150 // the feeds take many addresses at once
const GAP_BETWEEN_REQUESTS_MS = 1100 // adsb.fi allows about one a second
const STALE_SECONDS = 60

// The last position saved for each aircraft, so a parked one isn't saved every minute.
const lastSaved = new Map()

const FEET = 0.3048
const KNOTS = 1852 / 3600
const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null)

// One aircraft from the feed as a database row, or null if it has no recent position.
function toRow(raw, now) {
  const latitude = number(raw.lat)
  const longitude = number(raw.lon)
  const secondsAgo = number(raw.seen_pos) ?? number(raw.seen) ?? 0
  if (latitude === null || longitude === null || secondsAgo > STALE_SECONDS) return null

  const feet = number(raw.alt_geom) ?? number(raw.alt_baro)
  const knots = number(raw.gs)
  return {
    icao24: String(raw.hex).toUpperCase(),
    at: new Date(now - secondsAgo * 1000),
    latitude,
    longitude,
    altitude: feet === null ? null : feet * FEET,
    speed: knots === null ? null : knots * KNOTS,
    heading: number(raw.track) ?? number(raw.true_heading),
    onGround: raw.alt_baro === 'ground',
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Does one round: saves current positions, notifies about aircraft that have become
 * active (notifier.js), and deletes anything older than a week (saved areas: a day).
 */
export async function recordPositions() {
  await prisma.airPosition.deleteMany({ where: { at: { lt: new Date(Date.now() - KEEP_MS) } } })
  await deleteOldNotifications()
  // On its own: a problem here must not stop positions being recorded.
  await deleteOldSnapshots().catch((error) => console.warn(`Could not delete old snapshots: ${error.message}`))

  const watched = await prisma.airWatchlist.findMany({ distinct: ['icao24'], select: { icao24: true } })
  const addresses = watched.map((entry) => entry.icao24)

  for (let start = 0; start < addresses.length; start += PER_REQUEST) {
    if (start > 0) await wait(GAP_BETWEEN_REQUESTS_MS)
    const group = addresses.slice(start, start + PER_REQUEST)
    const asked = new Set(group)
    const { aircraft } = await askFeeds((feed) => feed.lookup('hex', group.join(',')))

    const now = Date.now()
    const positions = aircraft.map((raw) => toRow(raw, now)).filter((row) => row && asked.has(row.icao24))
    // Before leaving out the unchanged ones: a parked aircraft that is broadcasting is still active.
    await announceActive(group, positions, now)

    const rows = positions.filter((row) => lastSaved.get(row.icao24) !== `${row.latitude},${row.longitude}`)
    if (!rows.length) continue

    await prisma.airPosition.createMany({ data: rows, skipDuplicates: true })
    for (const row of rows) lastSaved.set(row.icao24, `${row.latitude},${row.longitude}`)
  }
}

/**
 * Records now, then a minute after each round finishes. Called once when the server starts.
 * Each round also counts the traffic in saved areas (sampler.js), one job after the
 * other so the feeds aren't asked twice at once.
 */
export function startRecorder() {
  async function round() {
    try {
      await recordPositions()
    } catch (error) {
      console.warn(`Could not record aircraft positions: ${error.message}`)
    }
    try {
      await sampleTraffic()
    } catch (error) {
      console.warn(`Could not count air traffic: ${error.message}`)
    }
    setTimeout(round, RECORD_MS)
  }
  round()
}

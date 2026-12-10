// Every five minutes, counts the planes in the air in each saved area, for the traffic charts.
// Called from the recorder's once-a-minute round (recorder.js).
import { prisma } from '../../db.js'
import { areaAircraft } from './controller.js'

export const KEEP_MS = 7 * 24 * 60 * 60 * 1000
// Rounds are a minute apart plus however long they take, so "five minutes" allows half a minute early.
const DUE_AFTER_MS = 4.5 * 60 * 1000
const GAP_BETWEEN_REQUESTS_MS = 1100 // adsb.fi allows about one a second

// The same altitude bands as the colours on the map (ALTITUDE_BANDS in the website's aircraft.js).
const LOW_BELOW_M = 3000
const HIGH_FROM_M = 9000
const FEET = 0.3048

// How many aircraft are in the air in each band. Parked ones, and ones with no position, are left out.
function countByAltitude(aircraft) {
  const counts = { low: 0, mid: 0, high: 0 }
  for (const raw of aircraft) {
    if (typeof raw.lat !== 'number' || typeof raw.lon !== 'number' || raw.alt_baro === 'ground') continue
    const feet = [raw.alt_geom, raw.alt_baro].find((value) => typeof value === 'number') ?? 0
    const metres = feet * FEET
    if (metres < LOW_BELOW_M) counts.low += 1
    else if (metres < HIGH_FROM_M) counts.mid += 1
    else counts.high += 1
  }
  return counts
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Counts every area that hasn't been counted for five minutes, and deletes counts older than a week. */
export async function sampleTraffic() {
  const now = Date.now()
  await prisma.airTrafficSample.deleteMany({ where: { at: { lt: new Date(now - KEEP_MS) } } })

  const due = await prisma.airRegion.findMany({
    where: { samples: { none: { at: { gt: new Date(now - DUE_AFTER_MS) } } } },
  })

  // Several people may have saved the same circle, so ask about each circle once.
  const circles = new Map() // "lat,lon,radius" -> { circle, regionIds }
  for (const { id, latitude, longitude, radius } of due) {
    const circle = [latitude, longitude, radius]
    const key = String(circle)
    if (!circles.has(key)) circles.set(key, { circle, regionIds: [] })
    circles.get(key).regionIds.push(id)
  }

  for (const { circle, regionIds } of circles.values()) {
    await wait(GAP_BETWEEN_REQUESTS_MS)
    try {
      const counts = countByAltitude((await areaAircraft(circle)).aircraft)
      const at = new Date()
      await prisma.airTrafficSample.createMany({ data: regionIds.map((regionId) => ({ regionId, at, ...counts })) })
    } catch (error) {
      // Nothing is stored, so the chart shows a gap instead of claiming the sky was empty.
      console.warn(`Could not count the traffic around ${circle}: ${error.message}`)
    }
  }
}

// Where planes are between two reports. No React or map in here.
//
// The feeds say where a plane was a few seconds ago, and we ask again every 15 seconds. In between,
// the map shows where it should be by now: its last report, moved on along its heading at its speed.
// The next report is never exactly there, so the plane closes that gap in a second and a half
// instead of jumping.
import { clamp, destinationPoint, distanceMeters, wrap180 } from './aircraft.js'

const LIMIT_MS = 60 * 1000 // no further ahead than this, since by then it may have turned or landed
const CLOSING_MS = 1500
const BIG_JUMP = 20000 // metres; closing a gap this wide would look like a rocket

const fliesOn = ({ live, onGround, speed, heading, lastContact }) =>
  live && !onGround && speed > 0 && heading != null && lastContact != null

/** Where an aircraft should be at `now`, as [lng, lat]. */
export function placeAt(aircraft, now) {
  const reported = [aircraft.longitude, aircraft.latitude]
  if (!fliesOn(aircraft)) return reported
  const seconds = clamp(now - aircraft.lastContact, 0, LIMIT_MS) / 1000
  return destinationPoint(reported, aircraft.heading, aircraft.speed * seconds)
}

/**
 * How an aircraft flies on once `report` is in: { report, since, metres, gap }. `glide` is what it
 * did until now, or undefined if it's new. The gap is how far it's drawn from where the report puts it.
 */
export function nextGlide(glide, report, now) {
  // Another area's answer can have an older report than the one it already flies on
  if (glide && report.live && (report.lastContact ?? now) <= glide.report.lastContact) return glide

  const [longitude, latitude] = placeAt(report, now)
  const drawn = glide ? drawnAt(glide, now) : report
  const metres = glide ? distanceMeters([drawn.longitude, drawn.latitude], [longitude, latitude]) : 0
  if (!glide || !report.live || metres > BIG_JUMP) {
    return { report, since: now, metres: 0, gap: { longitude: 0, latitude: 0, heading: 0 } }
  }
  return {
    report,
    since: now,
    metres,
    gap: {
      longitude: wrap180(drawn.longitude - longitude),
      latitude: drawn.latitude - latitude,
      heading: drawn.heading == null || report.heading == null ? 0 : wrap180(drawn.heading - report.heading),
    },
  }
}

/** The aircraft as the map draws it at `now`: where its report puts it, plus what's left of the gap. */
export function drawnAt({ report, since, gap }, now) {
  const [longitude, latitude] = placeAt(report, now)
  const share = clamp((now - since) / CLOSING_MS, 0, 1)
  const left = 1 - share * share * (3 - 2 * share) // from 1 to 0, starting and ending gently
  return {
    ...report,
    longitude: wrap180(longitude + gap.longitude * left),
    latitude: latitude + gap.latitude * left,
    heading: report.heading == null ? null : report.heading + gap.heading * left,
  }
}

/**
 * How long to wait before drawing them again: until the fastest has moved half a pixel. Every
 * drawing makes the map and all the glass over it redraw, so no more often than anyone can see.
 */
export function msToNextStep(glides, now, metresPerPixel) {
  let fastest = 0 // metres per second
  for (const { report, since, metres } of glides) {
    const flying = fliesOn(report) && now - report.lastContact < LIMIT_MS ? report.speed : 0
    const closing = now - since < CLOSING_MS ? (1.5 * metres * 1000) / CLOSING_MS : 0 // 1.5: at its fastest, halfway
    fastest = Math.max(fastest, flying + closing)
  }
  return fastest ? clamp((1000 * metresPerPixel) / 2 / fastest, 50, 2000) : Infinity
}

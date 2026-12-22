// The path of the followed aircraft: positions collected while following it.

export const TRAIL_MS = 10 * 60 * 1000

/** Past the date line, count on beyond 180° so a line from the longitude before takes the short way. */
export const unwrap = (longitude, before) => longitude + Math.round((before - longitude) / 360) * 360

/**
 * `trail` with the aircraft's current position added and earlier ones older than ten minutes
 * dropped. Returns the same array when there is nothing new.
 * Each point is { position: [lng, lat], at: milliseconds }.
 */
export function extendTrail(trail, aircraft, now = Date.now()) {
  const at = aircraft.lastContact?.getTime() ?? now
  const { latitude } = aircraft
  let { longitude } = aircraft

  const last = trail.at(-1)
  if (last) {
    longitude = unwrap(longitude, last.position[0])
    const moved = longitude !== last.position[0] || latitude !== last.position[1]
    if (!moved || at <= last.at) return trail
  }

  const recent = trail.filter((point) => now - point.at <= TRAIL_MS)
  return [...recent, { position: [longitude, latitude], at }] // however old, so a trail is never empty
}

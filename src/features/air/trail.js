// The path of the followed aircraft: positions collected while following it.

export const TRAIL_MS = 10 * 60 * 1000

/**
 * `trail` with the aircraft's current position added and anything older than ten minutes
 * dropped. Returns the same array when there is nothing new.
 * Each point is { position: [lng, lat], at: milliseconds }.
 */
export function extendTrail(trail, aircraft, now = Date.now()) {
  const at = aircraft.lastContact?.getTime() ?? now
  const { latitude } = aircraft
  let { longitude } = aircraft

  const last = trail.at(-1)
  if (last) {
    // Past the date line, count on beyond 180° so the line takes the short way.
    longitude += Math.round((last.position[0] - longitude) / 360) * 360
    const moved = longitude !== last.position[0] || latitude !== last.position[1]
    if (!moved || at <= last.at) return trail
  }

  return [...trail, { position: [longitude, latitude], at }].filter((point) => now - point.at <= TRAIL_MS)
}

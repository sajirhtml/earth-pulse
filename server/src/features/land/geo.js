// Shared geo and validation helpers for Land Module 3 server controllers.

const EARTH_RADIUS_M = 6371000

/** Great-circle distance in metres between two [lng, lat] coordinates. */
export function haversineMetres([lng1, lat1], [lng2, lat2]) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/** Total length in metres along an array of [lng, lat] coordinates. */
export function pathDistanceMetres(coords) {
  let total = 0
  for (let i = 1; i < coords.length; i++) {
    total += haversineMetres(coords[i - 1], coords[i])
  }
  return total
}

/** Validate latitude (-90..90) and longitude (-180..180). */
export function validCoords(latitude, longitude) {
  return (
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  )
}

/** Parse a positive integer id param, or return null if malformed. */
export function parseNumericId(raw) {
  if (!/^\d{1,9}$/.test(String(raw ?? ''))) return null
  const id = Number(raw)
  return id > 0 ? id : null
}

// Checks on what the browser sends, shared by the Air controllers.

/** An ICAO address, in capitals. */
export const isHexAddress = (text) => /^[0-9A-F]{6}$/.test(text)

/** Optional text, trimmed. Null if it isn't text or is too long. */
export function optionalText(value, maxLength) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.trim().length > maxLength) return null
  return value.trim()
}

/** The { icao24, callsign, registration } that says which aircraft is meant, or null if one is invalid. */
export function readAircraft(body) {
  const icao24 = typeof body?.icao24 === 'string' ? body.icao24.toUpperCase() : ''
  const callsign = optionalText(body?.callsign, 10)
  const registration = optionalText(body?.registration, 12)
  if (!isHexAddress(icao24) || callsign === null || registration === null) return null
  return { icao24, callsign, registration }
}

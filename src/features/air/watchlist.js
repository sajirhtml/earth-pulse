// Small helpers for the watchlist, with no React or network in them.

/** "family, weekly" -> ['family', 'weekly'] */
export const parseTags = (text) => text.split(',').map((tag) => tag.trim()).filter(Boolean)

export const entryTitle = ({ nickname, callsign, registration, icao24 }) =>
  nickname || callsign || registration || icao24

/**
 * What to show for a saved aircraft. `aircraft` is its live position, or undefined if the
 * feed didn't include it. `checked` is false until the feed has been asked about it.
 */
export function watchStatus(aircraft, checked) {
  if (aircraft) {
    return aircraft.onGround
      ? { label: 'On ground', color: 'var(--warning)' }
      : { label: 'Airborne', color: 'var(--accent)' }
  }
  return { label: checked ? 'Not broadcasting' : 'Checking…', color: 'var(--muted)' }
}

/** `list` plus any aircraft in `extra` it doesn't already have. */
export function addMissing(list, extra) {
  const known = new Set(list.map((item) => item.icao24))
  const missing = extra.filter((item) => !known.has(item.icao24))
  return missing.length ? [...list, ...missing] : list
}

// Small helpers for the watchlist, with no React or network in them.

/** "family, weekly" -> ['family', 'weekly'] */
export const parseTags = (text) => text.split(',').map((tag) => tag.trim()).filter(Boolean)

export const entryTitle = ({ nickname, callsign, registration, icao24 }) =>
  nickname || callsign || registration || icao24

/** What goes under the title: the callsign, and the registration or ICAO address. */
export function entryIdentity(entry, aircraft) {
  // The live callsign if it's flying; otherwise what it was when saved.
  const parts = [aircraft?.callsign ?? entry.callsign, entry.registration || entry.icao24]
  return parts.filter((part, index) => part && part !== entryTitle(entry) && parts.indexOf(part) === index).join(' · ')
}

/** Each entry with its live aircraft, if any: in the air first, then on the ground, then the rest. */
export function flyingFirst(entries, aircraft) {
  const place = (row) => (row.aircraft ? Number(row.aircraft.onGround) : 2)
  return entries
    .map((entry) => ({ entry, aircraft: aircraft.find((item) => item.icao24 === entry.icao24) }))
    .sort((a, b) => place(a) - place(b)) // keeps the list's own order within each group
}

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

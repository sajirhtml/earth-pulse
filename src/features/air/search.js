// Matching what was typed against aircraft we already have, and remembering recent picks.

const MIN_LENGTH = 2
const RECENT_COUNT = 3

// "a6-efw " and "A6EFW" are the same thing to someone searching.
export const normalise = (text) => text.replace(/[\s-]/g, '').toUpperCase()

/** Aircraft whose callsign, ICAO address or registration contains `text`, best matches first. */
export function matchAircraft(aircraft, text) {
  const wanted = normalise(text)
  if (wanted.length < MIN_LENGTH) return []

  // 0 = exact, 1 = starts with it, 2 = contains it, 3 = no match
  const rank = (item) => {
    const values = [item.callsign, item.icao24, item.registration].map((value) => normalise(value ?? ''))
    if (values.includes(wanted)) return 0
    if (values.some((value) => value.startsWith(wanted))) return 1
    if (values.some((value) => value.includes(wanted))) return 2
    return 3
  }

  return aircraft
    .map((item) => ({ item, score: rank(item) }))
    .filter(({ score }) => score < 3)
    .sort((a, b) => a.score - b.score)
    .map(({ item }) => item)
}

/** The worldwide lookup's results first (they're newest), then nearby ones it didn't include. */
export function combineResults(worldwide, nearby) {
  const found = new Set(worldwide.map((item) => item.icao24))
  return [...worldwide, ...nearby.filter((item) => !found.has(item.icao24))]
}

/** `recent` with this aircraft moved to the front. Only what's needed to show and find it. */
export function addRecent(recent, { icao24, callsign, registration }) {
  return [{ icao24, callsign, registration }, ...recent.filter((item) => item.icao24 !== icao24)].slice(0, RECENT_COUNT)
}

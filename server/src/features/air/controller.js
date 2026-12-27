// Live aircraft: passes the feeds' answers (feeds.js) to the browser.
// The browser can't ask the feeds itself, because they don't allow requests from web pages.
import { MAX_RADIUS_NM, areaAircraft, lookUp, sharedCircle } from './feeds.js'
import { isHexAddress } from './input.js'
import { savedSnapshot } from './snapshots.js'

// Sends the feeds' answer to the browser, or 502 if neither feed would give one.
// X-Answer-Age says how many milliseconds ago the feed gave it, because an answer is reused for up
// to 15 seconds. It's an age and not a time, since the browser's clock may be wrong. And it's a
// header, so that an answer sent twice stays the same text (see readAnswer in the app's aircraft.js).
export async function reply(res, answer) {
  try {
    const { answeredAt, ...body } = await answer
    if (answeredAt) res.set('X-Answer-Age', String(Date.now() - answeredAt)) // a saved snapshot has none
    res.json(body)
  } catch (error) {
    console.warn(`Aircraft feeds failed: ${error.message}`)
    res.status(502).json({ error: 'The aircraft feeds are not answering' })
  }
}

// Guess what was typed from its shape, so most searches need one request.
// Registrations usually have a hyphen ("A6-EFW"), but not all ("N12345").
function likelyKinds(text) {
  if (text.includes('-')) return ['registration']
  if (isHexAddress(text)) return ['hex', 'callsign']
  return ['callsign', 'registration']
}

// Tries each kind in turn and stops at the first that finds something.
async function searchFeeds(text) {
  let answer
  for (const kind of likelyKinds(text)) {
    answer = await lookUp(kind, text)
    if (answer.aircraft.length) break
  }
  return answer
}

// A value from the URL as a number between min and max, or null if it isn't one.
function numberBetween(value, min, max) {
  if (typeof value !== 'string' || value.trim() === '') return null
  const number = Number(value)
  return number >= min && number <= max ? number : null
}

// The circle (see sharedCircle) for the lat, lon and radius in the URL, or null if one is missing or out of range.
function circleFromQuery(query) {
  const lat = numberBetween(query.lat, -90, 90)
  const lon = numberBetween(query.lon, -180, 180)
  const radius = numberBetween(query.radius, 1, MAX_RADIUS_NM) // nautical miles
  return lat === null || lon === null || radius === null ? null : sharedCircle(lat, lon, radius)
}

const NEED_AREA = `Send lat, lon and a radius from 1 to ${MAX_RADIUS_NM}`

// Both feeds failed: the last answer saved for this area, or the same error if there is none.
async function snapshotInstead(circle, error) {
  const saved = await savedSnapshot(circle).catch(() => null)
  if (!saved) throw error
  console.warn(`Aircraft feeds failed, sending a saved snapshot: ${error.message}`)
  return saved
}

export async function getAircraft(req, res) {
  const circle = circleFromQuery(req.query)
  if (!circle) return res.status(400).json({ error: NEED_AREA })

  await reply(res, areaAircraft(circle).catch((error) => snapshotInstead(circle, error)))
}

// GET /api/air/snapshot?lat&lon&radius : the last positions saved for an area (see snapshots.js),
// without asking the feeds. 404 if nothing under a day old is saved for it.
export async function getSnapshot(req, res) {
  const circle = circleFromQuery(req.query)
  if (!circle) return res.status(400).json({ error: NEED_AREA })

  const saved = await savedSnapshot(circle)
  if (!saved) return res.status(404).json({ error: 'No saved positions for this area yet' })
  res.json(saved)
}

// GET /api/air/search?q=… : one aircraft by callsign, ICAO address or registration.
export async function searchAircraft(req, res) {
  const text = typeof req.query.q === 'string' ? req.query.q.replace(/\s/g, '').toUpperCase() : ''
  // Only letters, digits and hyphens, because this goes into the feed's URL.
  if (!/^[A-Z0-9-]{2,10}$/.test(text)) {
    return res.status(400).json({ error: 'Search for a callsign, ICAO address or registration' })
  }
  await reply(res, searchFeeds(text))
}

// GET /api/air/aircraft/:hex : where one aircraft is now, for following it.
export async function getOneAircraft(req, res) {
  const hex = req.params.hex.toUpperCase()
  if (!isHexAddress(hex)) return res.status(400).json({ error: 'An ICAO address is six hex characters' })
  await reply(res, lookUp('hex', hex))
}

// Live aircraft: asks the free ADS-B feeds and passes the answer to the browser.
// The browser can't ask them itself, because they don't allow requests from web pages.
import { savedSnapshot, saveSnapshot } from './snapshots.js'

// Tried in order; the first that answers wins. Neither needs a key.
// area() is every aircraft in a circle. lookup() is one aircraft anywhere in the world,
// by 'hex' (ICAO address), 'callsign' or 'registration', which must be complete.
const FEEDS = [
  {
    name: 'adsb.fi',
    timeoutMs: 8000,
    area: (lat, lon, radius) => `https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/${radius}`,
    lookup: (kind, value) => `https://opendata.adsb.fi/api/v2/${kind}/${value}`,
  },
  {
    name: 'adsb.lol',
    timeoutMs: 20000,
    area: (lat, lon, radius) => `https://api.adsb.lol/v2/point/${lat}/${lon}/${radius}`,
    lookup: (kind, value) => `https://api.adsb.lol/v2/${kind === 'registration' ? 'reg' : kind}/${value}`,
  },
]

// An answer is reused for a while, so ten visitors looking at the same area
// cause one request to the feed instead of ten.
const AREA_CACHE_MS = 15000
const LOOKUP_CACHE_MS = 4000 // shorter, so a followed aircraft keeps moving
const cache = new Map() // key -> { expires, promise }

// Two people never look at exactly the same point, so the centre is rounded to the
// nearest half degree and the circle widened enough to still cover what they asked for.
export function sharedCircle(lat, lon, radius) {
  return [
    Math.round(lat * 2) / 2,
    Math.round(lon * 2) / 2,
    // Rounding moves the centre by up to about 21 miles, so add 25, then go up to a multiple of 25.
    Math.min(250, Math.ceil((radius + 25) / 25) * 25),
  ]
}

// `urlFor(feed)` says what to ask each feed.
export async function askFeeds(urlFor) {
  let lastError
  for (const feed of FEEDS) {
    try {
      const response = await fetch(urlFor(feed), { signal: AbortSignal.timeout(feed.timeoutMs) })
      if (!response.ok) throw new Error(`${feed.name} returned ${response.status}`)
      const data = await response.json()
      return { source: feed.name, aircraft: data.aircraft ?? data.ac ?? [] }
    } catch (error) {
      lastError = error // try the next feed
    }
  }
  throw lastError
}

// Returns the cached answer for `key`, or calls `ask()` and remembers what it gives.
function cachedAnswer(key, lifetimeMs, ask) {
  const now = Date.now()
  for (const [oldKey, entry] of cache) {
    if (now >= entry.expires) cache.delete(oldKey)
  }

  if (!cache.has(key)) {
    // The promise is stored straight away, so visitors who arrive while we're
    // still waiting for the feed share the same request.
    const promise = ask()
    cache.set(key, { expires: now + lifetimeMs, promise })
    promise.catch(() => cache.delete(key)) // don't remember failures
  }
  return cache.get(key).promise
}

// Sends the feeds' answer to the browser, or 502 if neither feed would give one.
export async function reply(res, answer) {
  try {
    res.json(await answer)
  } catch (error) {
    console.warn(`Aircraft feeds failed: ${error.message}`)
    res.status(502).json({ error: 'The aircraft feeds are not answering' })
  }
}

// Every aircraft in a circle made by sharedCircle. Each fresh answer is also saved in the
// database (snapshots.js), so it can stand in when the feeds are down.
export const areaAircraft = (circle) =>
  cachedAnswer(`area:${circle}`, AREA_CACHE_MS, async () => {
    const answer = await askFeeds((feed) => feed.area(...circle))
    saveSnapshot(circle, answer) // not awaited: a slow database must not delay live aircraft
    return answer
  })

const isHexAddress = (text) => /^[0-9A-F]{6}$/.test(text)

export const lookUp = (kind, value) =>
  cachedAnswer(`${kind}:${value}`, LOOKUP_CACHE_MS, () => askFeeds((feed) => feed.lookup(kind, value)))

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
  const radius = numberBetween(query.radius, 1, 250) // nautical miles; the feeds' limit
  return lat === null || lon === null || radius === null ? null : sharedCircle(lat, lon, radius)
}

const NEED_AREA = 'Send lat, lon and a radius from 1 to 250'

export async function getAircraft(req, res) {
  const circle = circleFromQuery(req.query)
  if (!circle) return res.status(400).json({ error: NEED_AREA })

  try {
    res.json(await areaAircraft(circle))
  } catch (error) {
    // Both feeds failed: send the last answer saved for this area, if there is one.
    console.warn(`Aircraft feeds failed: ${error.message}`)
    const saved = await savedSnapshot(circle).catch(() => null)
    if (saved) return res.json(saved)
    res.status(502).json({ error: 'The aircraft feeds are not answering' })
  }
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

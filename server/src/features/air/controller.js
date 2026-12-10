// Live aircraft: asks the free ADS-B feeds and passes the answer to the browser.
// The browser can't ask them itself, because they don't allow requests from web pages.

// Tried in order; the first that answers wins. Neither needs a key.
const FEEDS = [
  {
    name: 'adsb.fi',
    timeoutMs: 8000,
    url: (lat, lon, radius) => `https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/${radius}`,
  },
  {
    name: 'adsb.lol',
    timeoutMs: 20000,
    url: (lat, lon, radius) => `https://api.adsb.lol/v2/point/${lat}/${lon}/${radius}`,
  },
]

// An answer is reused for 15 seconds, so ten visitors looking at the same area
// cause one request to the feed instead of ten.
const CACHE_MS = 15000
const cache = new Map() // "lat,lon,radius" -> { at, promise }

// Two people never look at exactly the same point, so the centre is rounded to the
// nearest half degree and the circle widened enough to still cover what they asked for.
function sharedCircle(lat, lon, radius) {
  return [
    Math.round(lat * 2) / 2,
    Math.round(lon * 2) / 2,
    // Rounding moves the centre by up to about 21 miles, so add 25, then go up to a multiple of 25.
    Math.min(250, Math.ceil((radius + 25) / 25) * 25),
  ]
}

async function askFeeds(lat, lon, radius) {
  let lastError
  for (const feed of FEEDS) {
    try {
      const response = await fetch(feed.url(lat, lon, radius), { signal: AbortSignal.timeout(feed.timeoutMs) })
      if (!response.ok) throw new Error(`${feed.name} returned ${response.status}`)
      const data = await response.json()
      return { source: feed.name, aircraft: data.aircraft ?? data.ac ?? [] }
    } catch (error) {
      lastError = error // try the next feed
    }
  }
  throw lastError
}

function cachedAnswer(lat, lon, radius) {
  const now = Date.now()
  for (const [key, entry] of cache) {
    if (now - entry.at >= CACHE_MS) cache.delete(key)
  }

  const key = `${lat},${lon},${radius}`
  if (!cache.has(key)) {
    // The promise is stored straight away, so visitors who arrive while we're
    // still waiting for the feed share the same request.
    const promise = askFeeds(lat, lon, radius)
    cache.set(key, { at: now, promise })
    promise.catch(() => cache.delete(key)) // don't remember failures
  }
  return cache.get(key).promise
}

// A value from the URL as a number between min and max, or null if it isn't one.
function numberBetween(value, min, max) {
  if (typeof value !== 'string' || value.trim() === '') return null
  const number = Number(value)
  return number >= min && number <= max ? number : null
}

export async function getAircraft(req, res) {
  const lat = numberBetween(req.query.lat, -90, 90)
  const lon = numberBetween(req.query.lon, -180, 180)
  const radius = numberBetween(req.query.radius, 1, 250) // nautical miles; the feeds' limit
  if (lat === null || lon === null || radius === null) {
    return res.status(400).json({ error: 'Send lat, lon and a radius from 1 to 250' })
  }

  try {
    res.json(await cachedAnswer(...sharedCircle(lat, lon, radius)))
  } catch (error) {
    console.warn(`Aircraft feeds failed: ${error.message}`)
    res.status(502).json({ error: 'The aircraft feeds are not answering' })
  }
}

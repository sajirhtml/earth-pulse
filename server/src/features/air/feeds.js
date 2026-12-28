// Asks the free ADS-B feeds for live aircraft, and remembers each answer for a few seconds.
// Used by the controllers and by the timed jobs (recorder.js, sampler.js).
import { saveSnapshot } from './snapshots.js'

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

export const MAX_RADIUS_NM = 250 // the feeds' limit
export const FEET = 0.3048 // the feeds give altitude in feet; we store metres

const GAP_BETWEEN_REQUESTS_MS = 1100 // adsb.fi allows about one a second

/** For jobs that ask several times in a row: wait this long between two requests. */
export const waitBetweenRequests = () => new Promise((resolve) => setTimeout(resolve, GAP_BETWEEN_REQUESTS_MS))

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
    Math.min(MAX_RADIUS_NM, Math.ceil((radius + 25) / 25) * 25),
  ]
}

// Online our server shares its address with other people's apps, and the feeds count requests per
// address. So a feed can be busy (429) because of them, and answer a moment later.
const ROUNDS = 3
const BUSY_WAIT_MS = 1500

// `urlFor(feed)` says what to ask each feed. answeredAt is when it answered: the answer may be
// sent again later, and then its age counts (see reply in controller.js).
export async function askFeeds(urlFor) {
  const problems = []
  let feeds = FEEDS
  for (let round = 1; round <= ROUNDS && feeds.length; round++) {
    if (round > 1) await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS))
    const busy = []
    for (const feed of feeds) {
      try {
        const response = await fetch(urlFor(feed), { signal: AbortSignal.timeout(feed.timeoutMs) })
        if (response.status === 429) busy.push(feed)
        if (!response.ok) throw new Error(`returned ${response.status}`)
        const answeredAt = Date.now()
        const data = await response.json()
        return { source: feed.name, aircraft: data.aircraft ?? data.ac ?? [], answeredAt }
      } catch (error) {
        problems.push(`${feed.name} ${error.message}`) // try the next feed
      }
    }
    feeds = busy // only these are worth asking again
  }
  throw new Error(problems.join(', '))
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

// Every aircraft in a circle made by sharedCircle. Each fresh answer is also saved in the
// database (snapshots.js), so it can stand in when the feeds are down.
export const areaAircraft = (circle) =>
  cachedAnswer(`area:${circle}`, AREA_CACHE_MS, async () => {
    const answer = await askFeeds((feed) => feed.area(...circle))
    saveSnapshot(circle, answer) // not awaited: a slow database must not delay live aircraft
    return answer
  })

export const lookUp = (kind, value) =>
  cachedAnswer(`${kind}:${value}`, LOOKUP_CACHE_MS, () => askFeeds((feed) => feed.lookup(kind, value)))

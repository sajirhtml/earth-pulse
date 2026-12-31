// Live roads and incidents around a place, from TomTom. The key stays on the server.
// TomTom covers part of the world: Bangladesh, for one, has no live traffic there.
const REQUEST_TIMEOUT_MS = 10000
const FLOW_CACHE_MS = 5 * 60 * 1000
const INCIDENT_CACHE_MS = 15 * 60 * 1000
const FAILED_CACHE_MS = 2 * 60 * 1000 // so an outage doesn't use up the day's requests

// TomTom's free allowance is per month and per service: 20,000 road requests, 20,000 routes
// and 2,500 incident requests. These daily limits stay under it. They're kept in memory, so
// they start again when the server restarts.
export const DAILY_LIMITS = { flow: 600, incidents: 75, routes: 600 }

export function createDailyBudget(limit) {
  let day = ''
  let requests = 0
  return (count = 1, now = new Date()) => {
    const today = now.toISOString().slice(0, 10)
    if (day !== today) {
      day = today
      requests = 0
    }
    if (requests + count > limit) return false
    requests += count
    return true
  }
}

const reserveFlow = createDailyBudget(DAILY_LIMITS.flow)
const reserveIncidents = createDailyBudget(DAILY_LIMITS.incidents)
export const reserveRoute = createDailyBudget(DAILY_LIMITS.routes)
const MAX_CACHE_ENTRIES = 500
const SAMPLE_OFFSET = 0.018
export const NEARBY_KM = 6 // the app shows 5 km; the rounding of the place takes up to 0.8

// TomTom's iconCategory -> our types. What isn't here, such as fog and rain, isn't shown.
const INCIDENT_TYPES = new Map([
  [1, 'accident'],
  [6, 'jam'],
  [7, 'road_closed'],
  [8, 'road_closed'],
  [9, 'roadworks'],
  [11, 'flooding'],
  [14, 'jam'], // broken-down vehicle
])

// TomTom gives no road names here, only how important the road is.
const ROAD_CLASSES = {
  FRC0: 'Motorway',
  FRC1: 'Major road',
  FRC2: 'Main road',
  FRC3: 'Secondary road',
  FRC4: 'Connecting road',
  FRC5: 'Local road',
  FRC6: 'Local road',
}

function statusFromRatio(ratio) {
  if (ratio >= 0.75) return 'free'
  if (ratio >= 0.55) return 'moderate'
  if (ratio >= 0.35) return 'heavy'
  return 'congested'
}

// About 1 km: people near each other share an answer, and TomTom never gets an exact position.
const roundPlace = (value) => Number(Number(value).toFixed(2))

function samplePoints(latitude, longitude) {
  const longitudeOffset = SAMPLE_OFFSET / Math.max(0.2, Math.cos((latitude * Math.PI) / 180))
  return [
    [latitude, longitude],
    [latitude + SAMPLE_OFFSET, longitude],
    [latitude - SAMPLE_OFFSET, longitude],
    [latitude, longitude + longitudeOffset],
    [latitude, longitude - longitudeOffset],
  ]
}

const sameLine = (a, b) => JSON.stringify(a.geometry.coordinates) === JSON.stringify(b.geometry.coordinates)

function incidentCoordinate(geometry) {
  let point = geometry?.coordinates
  if (!Array.isArray(point)) return null
  while (Array.isArray(point[0])) point = point[0]
  if (typeof point[0] !== 'number' || typeof point[1] !== 'number') return null
  return [point[0], point[1]]
}

function flowFeature(data, index) {
  const flow = data?.flowSegmentData
  const coordinates = flow?.coordinates?.coordinate
  const currentSpeed = Number(flow?.currentSpeed)
  const freeFlowSpeed = Number(flow?.freeFlowSpeed)
  if (!Array.isArray(coordinates) || coordinates.length < 2 || !Number.isFinite(currentSpeed) || !Number.isFinite(freeFlowSpeed) || freeFlowSpeed <= 0) {
    return null
  }

  const line = coordinates
    .filter((point) => Number.isFinite(point.longitude) && Number.isFinite(point.latitude))
    .map((point) => [point.longitude, point.latitude])
  if (line.length < 2) return null

  const ratio = Math.min(1, Math.max(0, currentSpeed / freeFlowSpeed))
  const name = ROAD_CLASSES[flow.frc] ?? 'Road'
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: line },
    properties: {
      id: `tomtom-${index}-${line[0][0].toFixed(4)}-${line[0][1].toFixed(4)}`,
      name: flow.roadClosure ? `${name} (closed)` : name,
      status: flow.roadClosure ? 'congested' : statusFromRatio(ratio),
      speedKmh: currentSpeed,
      freeFlowKmh: freeFlowSpeed,
      ratio: Number(ratio.toFixed(2)),
      updatedAt: new Date().toISOString(),
      source: 'tomtom',
    },
  }
}

function incidentRecord(item, index) {
  const properties = item?.properties ?? {}
  const coordinate = incidentCoordinate(item?.geometry)
  if (!coordinate) return null

  const event = properties.events?.[0]
  const iconCategory = Number(properties.iconCategory)
  const type = INCIDENT_TYPES.get(iconCategory)
  if (!type) return null
  const description = typeof event?.description === 'string' ? event.description : ''
  const roadName = [properties.from, properties.to].filter((part) => typeof part === 'string' && part.trim()).join(' to ')
  const delay = Number(properties.magnitudeOfDelay)

  return {
    id: `tomtom-${properties.id ?? index}`,
    source: 'tomtom',
    type,
    title: description || (type === 'accident' ? 'Road accident' : type === 'roadworks' ? 'Roadworks' : type === 'road_closed' ? 'Road closed' : 'Traffic delay'),
    description,
    severity: delay === 3 || type === 'road_closed' ? 'high' : delay === 2 ? 'moderate' : 'low',
    roadName,
    longitude: coordinate[0],
    latitude: coordinate[1],
    reportedAt: properties.startTime ?? new Date().toISOString(),
    active: true,
  }
}

/** The box around a place, { west, south, east, north }. */
export function boundsFor(latitude, longitude, radiusKm) {
  const latitudeOffset = radiusKm / 111
  const longitudeOffset = radiusKm / (111 * Math.max(0.2, Math.cos((latitude * Math.PI) / 180)))
  return {
    west: Math.max(-180, longitude - longitudeOffset),
    south: Math.max(-90, latitude - latitudeOffset),
    east: Math.min(180, longitude + longitudeOffset),
    north: Math.min(90, latitude + latitudeOffset),
  }
}

export function createTomTomTrafficProvider({
  fetchImpl = fetch,
  getApiKey = () => process.env.TOMTOM_KEY,
  flowCacheMs = FLOW_CACHE_MS,
  incidentCacheMs = INCIDENT_CACHE_MS,
  failedCacheMs = FAILED_CACHE_MS,
  canAskFlow = reserveFlow,
  canAskIncidents = reserveIncidents,
  now = () => Date.now(),
} = {}) {
  const cache = new Map()

  async function cached(key, cacheMs, load) {
    const existing = cache.get(key)
    if (existing && existing.expiresAt > now()) return existing.value
    if (existing) cache.delete(key)

    const pending = load()
    cache.set(key, { value: pending, expiresAt: now() + cacheMs })
    try {
      const value = await pending
      cache.delete(key)
      if (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value)
      cache.set(key, { value, expiresAt: now() + cacheMs })
      return value
    } catch (error) {
      if (cache.get(key)?.value === pending) cache.set(key, { value: pending, expiresAt: now() + failedCacheMs })
      throw error
    }
  }

  async function requestJson(url) {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}))
      const message = errorBody.detailedError?.message || errorBody.error || `HTTP ${response.status}`
      throw new Error(`TomTom traffic: ${message}`)
    }
    return response.json()
  }

  async function getNearbyTraffic(exactLatitude, exactLongitude) {
    const latitude = roundPlace(exactLatitude)
    const longitude = roundPlace(exactLongitude)
    const apiKey = getApiKey()
    if (!apiKey) {
      return { state: 'unavailable', features: [], message: "Live traffic isn't set up on this server." }
    }

    return cached(`flow:${latitude}:${longitude}`, flowCacheMs, async () => {
      const points = samplePoints(latitude, longitude)
      if (!canAskFlow(points.length)) throw new Error('the daily limit for roads is reached')
      const results = await Promise.allSettled(points.map(async ([lat, lon], index) => {
        const params = new URLSearchParams({ point: `${lat},${lon}`, unit: 'kmph', key: apiKey })
        const url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/relative0/10/json?${params}`
        try {
          return flowFeature(await requestJson(url), index)
        } catch (error) {
          if (error.message.includes('Point too far from nearest existing segment')) return null
          throw error
        }
      }))
      const features = results
        .filter((result) => result.status === 'fulfilled' && result.value)
        .map((result) => result.value)
        // Two points can lie on the same road.
        .filter((road, i, roads) => roads.findIndex((other) => sameLine(other, road)) === i)
      const failed = results.find((result) => result.status === 'rejected')
      if (!features.length && failed) throw failed.reason
      if (!features.length) {
        return { state: 'unavailable', features, updatedAt: null, message: 'There is no live traffic data for this area.' }
      }
      return {
        state: 'live',
        features,
        updatedAt: new Date(now()).toISOString(),
        message: '',
      }
    })
  }

  async function getNearbyIncidents(exactLatitude, exactLongitude) {
    const latitude = roundPlace(exactLatitude)
    const longitude = roundPlace(exactLongitude)
    const apiKey = getApiKey()
    if (!apiKey) {
      return { state: 'unavailable', incidents: [], message: "Live incidents aren't set up on this server." }
    }

    return cached(`incidents:${latitude}:${longitude}`, incidentCacheMs, async () => {
      if (!canAskIncidents()) throw new Error('the daily limit for incidents is reached')
      const bounds = boundsFor(latitude, longitude, NEARBY_KM)
      const bbox = `${bounds.west},${bounds.south},${bounds.east},${bounds.north}`
      const fields = '{incidents{type,geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,startTime,from,to,events{description}}}}'
      const params = new URLSearchParams({ key: apiKey, bbox, fields, language: 'en-US', timeValidityFilter: 'present' })
      const url = `https://api.tomtom.com/traffic/services/5/incidentDetails?${params}`
      const data = await requestJson(url)
      const source = Array.isArray(data.incidents) ? data.incidents : []
      return {
        state: 'live',
        incidents: source.map(incidentRecord).filter(Boolean),
        updatedAt: new Date(now()).toISOString(),
        message: '',
      }
    })
  }

  return { getNearbyTraffic, getNearbyIncidents }
}

export const tomTomTrafficProvider = createTomTomTrafficProvider()
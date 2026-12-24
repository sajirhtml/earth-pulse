const REQUEST_TIMEOUT_MS = 10000
const CACHE_MS = 60 * 1000
const MAX_CACHE_ENTRIES = 500
const SAMPLE_OFFSET = 0.018

const INCIDENT_TYPES = new Map([
  [1, 'accident'],
  [6, 'jam'],
  [7, 'road_closed'],
  [8, 'road_closed'],
  [9, 'roadworks'],
  [11, 'flooding'],
])

function statusFromRatio(ratio) {
  if (ratio >= 0.75) return 'free'
  if (ratio >= 0.55) return 'moderate'
  if (ratio >= 0.35) return 'heavy'
  return 'congested'
}

function cacheCoordinate(value) {
  return Number(value).toFixed(2)
}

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
  const name = typeof flow.roadName === 'string' && flow.roadName.trim()
    ? flow.roadName.trim()
    : `Nearby road ${index + 1}`
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: line },
    properties: {
      id: `tomtom-${index}-${line[0][0].toFixed(4)}-${line[0][1].toFixed(4)}`,
      name,
      status: statusFromRatio(ratio),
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
  const type = INCIDENT_TYPES.get(iconCategory) ?? 'jam'
  const description = typeof event?.description === 'string' ? event.description : ''
  const roadName = [properties.from, properties.to].filter((part) => typeof part === 'string' && part.trim()).join(' to ')
  const delay = Number(properties.magnitudeOfDelay)

  return {
    id: `tomtom-${properties.id ?? index}`,
    source: 'tomtom',
    type,
    title: description || (type === 'accident' ? 'Road accident' : type === 'roadworks' ? 'Roadworks' : type === 'road_closed' ? 'Road closed' : 'Traffic delay'),
    description,
    severity: delay >= 3 ? 'high' : delay >= 2 ? 'moderate' : 'low',
    roadName,
    longitude: coordinate[0],
    latitude: coordinate[1],
    reportedAt: properties.startTime ?? new Date().toISOString(),
    active: true,
  }
}

function boundsFor(latitude, longitude, radiusKm) {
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
  cacheMs = CACHE_MS,
  now = () => Date.now(),
} = {}) {
  const cache = new Map()

  async function cached(key, load) {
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
      if (cache.get(key)?.value === pending) cache.delete(key)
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

  async function getNearbyTraffic(latitude, longitude) {
    const apiKey = getApiKey()
    if (!apiKey) {
      return { state: 'unavailable', features: [], message: 'Add a TomTom key with Traffic Flow access to load live roads.' }
    }

    const cacheKey = `flow:${cacheCoordinate(latitude)}:${cacheCoordinate(longitude)}`
    return cached(cacheKey, async () => {
      const points = samplePoints(latitude, longitude)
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
      if (!features.length && results.every((result) => result.status === 'rejected')) {
        throw results[0].reason
      }
      return {
        state: 'live',
        features,
        updatedAt: new Date(now()).toISOString(),
        message: features.length ? '' : 'No mapped road segments were returned near this location.',
      }
    })
  }

  async function getNearbyIncidents(latitude, longitude) {
    const apiKey = getApiKey()
    if (!apiKey) {
      return { state: 'unavailable', incidents: [], message: 'Add a TomTom key with Incident Details access to load live incidents.' }
    }

    const cacheKey = `incidents:${cacheCoordinate(latitude)}:${cacheCoordinate(longitude)}`
    return cached(cacheKey, async () => {
      const bounds = boundsFor(latitude, longitude, 5)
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
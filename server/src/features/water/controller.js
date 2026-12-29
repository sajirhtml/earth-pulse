import { recordVesselDetails } from './positions.js'

const AIS_API = 'https://ais.openwaters.io/v1'
const USER_AGENT = 'EarthPulse/1.0 (https://github.com/sajirhtml/earth-pulse)'
const CACHE_MS = 10000
const areaCache = new Map()

function parseBounds(value) {
  if (typeof value !== 'string') return null
  const bounds = value.split(',').map(Number)
  if (bounds.length !== 4 || bounds.some((number) => !Number.isFinite(number))) return null
  const [south, west, north, east] = bounds
  if (south < -90 || north > 90 || south >= north || west < -180 || east > 180 || west >= east) return null
  if ((north - south) * (east - west) > 100.1) return null
  return bounds.map((number) => number.toFixed(3))
}

async function requestJson(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/geo+json, application/json' },
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw new Error(`Open Waters returned ${response.status}`)
  return response.json()
}

async function requestVesselsInArea(bounds) {
  const [south, west, north, east] = bounds
  const url = new URL(`${AIS_API}/vessels`)
  url.searchParams.set('bbox', `${south},${west},${north},${east}`)
  url.searchParams.set('max_age_moving', '30m')
  url.searchParams.set('kind', 'vessel')
  return requestJson(url)
    .then((payload) => ({ payload, fetchedAt: new Date() }))
}

async function vesselsInArea(bounds) {
  const key = bounds.join(',')
  for (const [cachedKey, entry] of areaCache) {
    if (entry.expires <= Date.now()) areaCache.delete(cachedKey)
  }
  const cached = areaCache.get(key)
  if (cached && cached.expires > Date.now()) return cached.promise

  const promise = requestVesselsInArea(bounds)
    .catch((error) => {
      areaCache.delete(key)
      throw error
    })
  areaCache.set(key, { expires: Date.now() + CACHE_MS, promise })
  return promise
}

export async function fetchVesselsInBounds(bounds, { fresh = false } = {}) {
  const parsed = parseBounds(bounds.join(','))
  if (!parsed) throw new Error('The saved zone is too large for one AIS coverage request')
  if (fresh) return (await requestVesselsInArea(parsed)).payload
  return (await vesselsInArea(parsed)).payload
}

export async function listVessels(req, res) {
  const bounds = parseBounds(req.query.bbox)
  if (!bounds) {
    return res.status(400).json({ error: 'bbox must be south,west,north,east and cover at most 100 square degrees' })
  }
  let answer
  try {
    answer = await vesselsInArea(bounds)
  } catch (error) {
    console.warn(`AIS area feed failed: ${error.message}`)
    return res.status(502).json({ error: 'The AIS service is not answering' })
  }
  res.json(answer.payload)
}

export async function getVessel(req, res) {
  const mmsi = req.params.mmsi
  if (!/^\d{9}$/.test(mmsi)) return res.status(400).json({ error: 'MMSI must be nine digits' })
  let vessel
  try {
    vessel = await requestJson(`${AIS_API}/vessels/${mmsi}`)
  } catch (error) {
    console.warn(`AIS vessel details failed: ${error.message}`)
    return res.status(502).json({ error: 'Vessel details are not answering' })
  }
  res.json(vessel)
  if (req.query.record === '1') {
    void recordVesselDetails(vessel)
      .catch((error) => console.warn(`Could not save a followed vessel position: ${error.message}`))
  }
}

export async function searchVessels(req, res) {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : ''
  if (!query) return res.status(400).json({ error: 'q must contain a vessel name or MMSI' })
  if (query.length > 100) return res.status(400).json({ error: 'q must be 100 characters or fewer' })

  const url = new URL(`${AIS_API}/vessels`)
  url.searchParams.set('q', query)
  try {
    res.json(await requestJson(url))
  } catch (error) {
    console.warn(`AIS vessel search failed: ${error.message}`)
    res.status(502).json({ error: 'Vessel search is not answering' })
  }
}

export async function getVesselTrack(req, res) {
  const { mmsi } = req.params
  if (!/^\d{9}$/.test(mmsi)) return res.status(400).json({ error: 'MMSI must be nine digits' })

  const url = new URL(`${AIS_API}/vessels/${mmsi}/track`)
  for (const key of ['from', 'to', 'interval', 'limit', 'format']) {
    if (typeof req.query[key] === 'string') url.searchParams.set(key, req.query[key])
  }
  try {
    res.json(await requestJson(url))
  } catch (error) {
    console.warn(`AIS vessel track failed: ${error.message}`)
    res.status(502).json({ error: 'Vessel track is not answering' })
  }
}

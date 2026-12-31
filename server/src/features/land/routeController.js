// Traffic-aware routing between two saved places for Land Module 3 (/api/land/route).
// Uses TomTom Routing API when TOMTOM_KEY is set (and DEMO_TRAFFIC !== 'true'). It knows the roads of
// more countries than it has live traffic for, so the answer says if traffic is in it (`liveTraffic`).
// otherwise routes over the MySQL LandRoadSegment traffic graph using Dijkstra by live travel time.
import { prisma } from '../../db.js'
import { haversineMetres, parseNumericId, pathDistanceMetres } from './geo.js'
import { reserveRoute, tomTomTrafficProvider } from './liveTraffic.js'

const REQUEST_TIMEOUT_MS = 10000
const SNAP_NODE_M = 80
const MAX_CONNECT_TO_NETWORK_M = 15000
const ACCESS_SPEED_KMH = 25
const FALLBACK_ROAD_FACTOR = 1.3
const FALLBACK_SPEED_KMH = 28
const MAX_ROUTE_GAP_M = 500

/** Build a graph over LandRoadSegment endpoints and find the fastest traffic-aware path. */
export function routeOnRoadNetwork(fromPlace, toPlace, segments) {
  const fromPt = [fromPlace.longitude, fromPlace.latitude]
  const toPt = [toPlace.longitude, toPlace.latitude]

  const nodes = [] // { pt: [lng, lat] }
  const edges = [] // adj list per node index: { to, coords, distM, trafficS, freeFlowS }

  function getOrAddNode(pt) {
    for (let i = 0; i < nodes.length; i++) {
      if (haversineMetres(nodes[i].pt, pt) <= SNAP_NODE_M) return i
    }
    const idx = nodes.length
    nodes.push({ pt })
    edges.push([])
    return idx
  }

  for (const seg of segments) {
    const coords = Array.isArray(seg.coordinates) ? seg.coordinates : []
    if (coords.length < 2) continue
    const startIdx = getOrAddNode(coords[0])
    const endIdx = getOrAddNode(coords[coords.length - 1])
    if (startIdx === endIdx) continue

    const distM = pathDistanceMetres(coords)
    const liveSpeed = Math.max(3, Number(seg.speedKmh) || 20)
    const freeSpeed = Math.max(liveSpeed, Number(seg.freeFlowKmh) || liveSpeed)
    const trafficS = (distM / 1000 / liveSpeed) * 3600
    const freeFlowS = (distM / 1000 / freeSpeed) * 3600

    edges[startIdx].push({ to: endIdx, coords, distM, trafficS, freeFlowS })
    edges[endIdx].push({ to: startIdx, coords: [...coords].reverse(), distM, trafficS, freeFlowS })
  }

  if (nodes.length >= 2) {
    const nearest = (pt) => {
      let bestIdx = -1
      let bestDist = Infinity
      for (let i = 0; i < nodes.length; i++) {
        const d = haversineMetres(pt, nodes[i].pt)
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      }
      return { idx: bestIdx, distM: bestDist }
    }

    const startSnap = nearest(fromPt)
    const endSnap = nearest(toPt)

    if (
      startSnap.idx >= 0 &&
      endSnap.idx >= 0 &&
      startSnap.distM <= MAX_CONNECT_TO_NETWORK_M &&
      endSnap.distM <= MAX_CONNECT_TO_NETWORK_M &&
      // Otherwise getting to the stored roads and back is longer than the trip itself.
      startSnap.distM + endSnap.distM < haversineMetres(fromPt, toPt)
    ) {
      const dist = Array(nodes.length).fill(Infinity)
      const prev = Array(nodes.length).fill(null)
      const visited = Array(nodes.length).fill(false)
      dist[startSnap.idx] = 0

      for (let step = 0; step < nodes.length; step++) {
        let u = -1
        for (let i = 0; i < nodes.length; i++) {
          if (!visited[i] && (u === -1 || dist[i] < dist[u])) u = i
        }
        if (u === -1 || dist[u] === Infinity || u === endSnap.idx) break
        visited[u] = true

        for (const edge of edges[u]) {
          const alt = dist[u] + edge.trafficS
          if (alt < dist[edge.to]) {
            dist[edge.to] = alt
            prev[edge.to] = { node: u, edge }
          }
        }
      }

      if (dist[endSnap.idx] < Infinity) {
        const chain = []
        let cur = endSnap.idx
        while (prev[cur]) {
          chain.push(prev[cur].edge)
          cur = prev[cur].node
        }
        chain.reverse()

        const coordinates = [fromPt]
        let distanceMeters = startSnap.distM + endSnap.distM
        let accessS = ((startSnap.distM + endSnap.distM) / 1000 / ACCESS_SPEED_KMH) * 3600
        let trafficS = accessS
        let freeFlowS = accessS

        for (const edge of chain) {
          for (const pt of edge.coords) {
            const last = coordinates[coordinates.length - 1]
            if (last[0] !== pt[0] || last[1] !== pt[1]) coordinates.push(pt)
          }
          distanceMeters += edge.distM
          trafficS += edge.trafficS
          freeFlowS += edge.freeFlowS
        }
        const last = coordinates[coordinates.length - 1]
        if (last[0] !== toPt[0] || last[1] !== toPt[1]) coordinates.push(toPt)

        return {
          distanceMeters: Math.round(distanceMeters),
          travelTimeSeconds: Math.max(60, Math.round(trafficS)),
          trafficDelaySeconds: Math.max(0, Math.round(trafficS - freeFlowS)),
          provider: 'local-network',
          coordinates,
        }
      }
    }
  }

  // Fallback for places outside the seeded road network.
  const straightM = haversineMetres(fromPt, toPt)
  const distanceMeters = Math.round(straightM * FALLBACK_ROAD_FACTOR)
  const avgRatio =
    segments.length > 0
      ? segments.reduce(
          (sum, seg) => sum + (seg.freeFlowKmh > 0 ? Math.min(1, seg.speedKmh / seg.freeFlowKmh) : 1),
          0,
        ) / segments.length
      : 1
  const freeFlowS = (distanceMeters / 1000 / FALLBACK_SPEED_KMH) * 3600
  const trafficS = freeFlowS / Math.max(0.25, avgRatio)

  return {
    distanceMeters,
    travelTimeSeconds: Math.max(60, Math.round(trafficS)),
    trafficDelaySeconds: Math.max(0, Math.round(trafficS - freeFlowS)),
    provider: 'estimate',
    coordinates: [fromPt, toPt],
  }
}

async function fetchTomTomRoute(fromPlace, toPlace, key, fetchImpl) {
  const origin = `${fromPlace.latitude},${fromPlace.longitude}`
  const dest = `${toPlace.latitude},${toPlace.longitude}`
  const params = new URLSearchParams({
    key,
    traffic: 'true',
    departAt: 'now',
    travelMode: 'car',
  })
  const url = `https://api.tomtom.com/routing/1/calculateRoute/${origin}:${dest}/json?${params}`
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`TomTom routing returned ${response.status}`)
  const data = await response.json()
  const route = data.routes?.[0]
  const summary = route?.summary
  if (!summary) throw new Error('TomTom routing missing summary')

  const points = (route.legs ?? []).flatMap((leg) => leg.points ?? [])
  const coordinates = points
    .filter((p) => Number.isFinite(p?.longitude) && Number.isFinite(p?.latitude))
    .map((p) => [p.longitude, p.latitude])
  if (coordinates.length < 2) throw new Error('TomTom routing missing coordinates')
  // Where TomTom knows few roads, as in Dhaka, its route can begin and end kilometres from the places.
  const gap = Math.max(
    haversineMetres([fromPlace.longitude, fromPlace.latitude], coordinates[0]),
    haversineMetres([toPlace.longitude, toPlace.latitude], coordinates[coordinates.length - 1]),
  )
  if (gap > MAX_ROUTE_GAP_M) throw new Error(`TomTom has no road near one of the places (${Math.round(gap)} m away)`)

  return {
    distanceMeters: Math.round(Number(summary.lengthInMeters) || 0),
    travelTimeSeconds: Math.max(60, Math.round(Number(summary.travelTimeInSeconds) || 0)),
    trafficDelaySeconds: Math.max(0, Math.round(Number(summary.trafficDelayInSeconds) || 0)),
    provider: 'tomtom',
    coordinates,
  }
}

async function startsInLiveTraffic(place) {
  try {
    return (await tomTomTrafficProvider.getNearbyTraffic(place.latitude, place.longitude)).state === 'live'
  } catch {
    return false
  }
}

export function createRouteHandler({
  db = prisma,
  fetchImpl = globalThis.fetch,
  getTomTomKey = () => (process.env.DEMO_TRAFFIC === 'true' ? '' : process.env.TOMTOM_KEY),
  reserveRequest = reserveRoute,
  hasLiveTraffic = startsInLiveTraffic,
} = {}) {
  return async function planRoute(req, res) {
    const fromId = parseNumericId(req.query.from)
    const toId = parseNumericId(req.query.to)
    if (!fromId || !toId) {
      return res.status(400).json({ error: 'Choose both a start place and a destination place' })
    }
    if (fromId === toId) {
      return res.status(400).json({ error: 'Choose two different saved places' })
    }

    const [fromPlace, toPlace] = await Promise.all([
      db.landPlace.findUnique({ where: { id: fromId } }),
      db.landPlace.findUnique({ where: { id: toId } }),
    ])
    if (!fromPlace || !toPlace) {
      return res.status(404).json({ error: 'One of those saved places no longer exists' })
    }
    if (fromPlace.userId !== req.user.id || toPlace.userId !== req.user.id) {
      return res.status(403).json({ error: 'You can only plan routes between your own places' })
    }

    let computed = null
    const tomtomKey = getTomTomKey()
    if (tomtomKey && reserveRequest()) {
      try {
        computed = await fetchTomTomRoute(fromPlace, toPlace, tomtomKey, fetchImpl)
        computed.liveTraffic = await hasLiveTraffic(fromPlace)
      } catch (error) {
        console.warn(`TomTom route failed, falling back to local road network: ${error.message}`)
      }
    }

    if (!computed) {
      const segments = await db.landRoadSegment.findMany({ orderBy: { id: 'asc' } })
      computed = routeOnRoadNetwork(fromPlace, toPlace, segments)
    }

    res.json({
      route: {
        from: { id: fromPlace.id, name: fromPlace.name },
        to: { id: toPlace.id, name: toPlace.name },
        liveTraffic: false,
        ...computed,
      },
    })
  }
}

export const planRoute = createRouteHandler()

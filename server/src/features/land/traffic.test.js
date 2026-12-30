// Unit tests for Land traffic flow & incident internal API handlers (no live MySQL required).
// Run from project root: node --test "server/src/features/land/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createTrafficHandlers,
  parseBbox,
  parseTypes,
  segmentInBbox,
  trafficSourceStatus,
  toSegmentFeature,
  validateIncidentInput,
} from './trafficController.js'
import {
  createDailyTomTomBudget,
  MAX_DAILY_TOMTOM_REQUESTS,
} from './tomtomTraffic.js'

function mockRes() {
  const res = { statusCode: 200, body: null }
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (payload) => {
    res.body = payload
    return res
  }
  res.sendStatus = (code) => {
    res.statusCode = code
    return res
  }
  return res
}

test('parseBbox validates ordering and coordinate ranges', () => {
  assert.deepEqual(parseBbox('90.3,23.7,90.5,23.9'), {
    west: 90.3,
    south: 23.7,
    east: 90.5,
    north: 23.9,
  })
  assert.equal(parseBbox('90.5,23.7,90.3,23.9'), null)
  assert.equal(parseBbox('bad'), null)
  assert.equal(parseBbox('-190,0,10,10'), null)
})

test('parseTypes keeps only allowed incident types', () => {
  assert.deepEqual(parseTypes('accident, roadworks,unknown,accident'), ['accident', 'roadworks'])
  assert.deepEqual(parseTypes('unknown'), [])
  assert.equal(parseTypes(''), null)
})

test('trafficSourceStatus does not label demo or unavailable traffic as live', () => {
  assert.deepEqual(trafficSourceStatus({ demoMode: true, hasProviderKey: true }), {
    state: 'demo',
    message: 'Showing demo traffic data.',
  })
  assert.deepEqual(trafficSourceStatus({ demoMode: false, hasProviderKey: false }), {
    state: 'demo',
    message: "Live traffic isn't available right now.",
  })
  assert.deepEqual(trafficSourceStatus({ demoMode: false, hasProviderKey: true }), {
    state: 'live',
    message: '',
  })
})

test('TomTom request reservations stop at the daily cap and reset on a new UTC day', async () => {
  const reserve = createDailyTomTomBudget(2)
  const dayOne = new Date('2026-12-30T12:00:00.000Z')
  assert.equal(reserve(dayOne), true)
  assert.equal(reserve(dayOne), true)
  assert.equal(reserve(dayOne), false)
  assert.equal(reserve(new Date('2026-12-31T00:00:00.000Z')), true)
  assert.equal(MAX_DAILY_TOMTOM_REQUESTS, 2000)
})

test('segmentInBbox matches segments with at least one point inside bounds', () => {
  const bbox = { west: 90.3, south: 23.7, east: 90.42, north: 23.82 }
  assert.equal(segmentInBbox([[90.35, 23.75], [90.5, 23.9]], bbox), true)
  assert.equal(segmentInBbox([[90.1, 23.1], [90.2, 23.2]], bbox), false)
})

test('toSegmentFeature formats GeoJSON with clamped speed ratio', () => {
  const feature = toSegmentFeature({
    id: 1,
    name: 'Airport Road',
    status: 'moderate',
    speedKmh: 30,
    freeFlowKmh: 60,
    coordinates: [[90.4, 23.8], [90.41, 23.81]],
    updatedAt: new Date('2026-12-23T12:00:00.000Z'),
  })
  assert.equal(feature.type, 'Feature')
  assert.equal(feature.geometry.type, 'LineString')
  assert.equal(feature.properties.ratio, 0.5)
})

test('validateIncidentInput accepts valid data and rejects bad input', () => {
  const ok = validateIncidentInput({
    type: 'accident',
    title: 'Fender bender',
    description: 'Left lane blocked',
    severity: 'high',
    roadName: 'Airport Road',
    latitude: 23.81,
    longitude: 90.41,
  })
  assert.ok(ok.data)
  assert.equal(ok.data.type, 'accident')

  assert.ok(validateIncidentInput({ type: 'meteor', title: 'X', latitude: 23, longitude: 90 }).error)
  assert.ok(validateIncidentInput({ type: 'accident', title: '', latitude: 23, longitude: 90 }).error)
  assert.ok(validateIncidentInput({ type: 'accident', title: 'X', latitude: 95, longitude: 90 }).error)
})

test('listTraffic returns FeatureCollection filtered by bbox', async () => {
  const db = {
    landRoadSegment: {
      findMany: async () => [
        { id: 1, name: 'Inside', status: 'free', speedKmh: 50, freeFlowKmh: 55, coordinates: [[90.4, 23.8]], updatedAt: new Date() },
        { id: 2, name: 'Outside', status: 'heavy', speedKmh: 10, freeFlowKmh: 40, coordinates: [[92.0, 22.0]], updatedAt: new Date() },
      ],
    },
  }
  const { listTraffic } = createTrafficHandlers(db)
  const res = mockRes()
  const previousDemoMode = process.env.DEMO_TRAFFIC
  process.env.DEMO_TRAFFIC = 'true'
  try {
    await listTraffic({ query: { bbox: '90.3,23.7,90.5,23.9' } }, res)
  } finally {
    if (previousDemoMode === undefined) delete process.env.DEMO_TRAFFIC
    else process.env.DEMO_TRAFFIC = previousDemoMode
  }
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.type, 'FeatureCollection')
  assert.equal(res.body.features.length, 1)
  assert.equal(res.body.features[0].properties.name, 'Inside')
  assert.equal(res.body.state, 'demo')
  assert.equal(res.body.message, 'Showing demo traffic data.')
})

test('createIncident stores req.user.id and deleteIncident enforces ownership', async () => {
  const rows = new Map()
  const db = {
    landTrafficIncident: {
      create: async ({ data }) => {
        const row = { id: 42, ...data, reportedAt: new Date() }
        rows.set(row.id, row)
        return row
      },
      findUnique: async ({ where }) => rows.get(where.id) ?? null,
      update: async ({ where, data }) => {
        const row = rows.get(where.id)
        Object.assign(row, data)
        return row
      },
    },
  }
  const { createIncident, deleteIncident } = createTrafficHandlers(db)

  const createRes = mockRes()
  await createIncident(
    {
      user: { id: 7, role: 'USER' },
      body: { type: 'roadworks', title: 'Lane closure', latitude: 23.8, longitude: 90.4 },
    },
    createRes,
  )
  assert.equal(createRes.statusCode, 201)
  assert.equal(createRes.body.incident.userId, 7)

  const forbiddenRes = mockRes()
  await deleteIncident({ params: { id: '42' }, user: { id: 8, role: 'USER' } }, forbiddenRes)
  assert.equal(forbiddenRes.statusCode, 403)

  const deleteRes = mockRes()
  await deleteIncident({ params: { id: '42' }, user: { id: 7, role: 'USER' } }, deleteRes)
  assert.equal(deleteRes.statusCode, 204)
  assert.equal(rows.get(42).active, false)
  assert.ok(rows.get(42).resolvedAt instanceof Date)
})

test('listIncidentHistory returns cleared accidents newest first with reporter name', async () => {
  const db = {
    landTrafficIncident: {
      findMany: async ({ where, orderBy, take }) => {
        assert.equal(where.active, false)
        assert.equal(where.type, 'accident')
        assert.equal(orderBy.reportedAt, 'desc')
        assert.equal(take, 50)
        return [
          {
            id: 3,
            type: 'accident',
            title: 'Recent crash',
            active: false,
            reportedAt: new Date('2026-12-18T09:00:00Z'),
            resolvedAt: new Date('2026-12-18T10:00:00Z'),
            user: { name: 'Alex' },
          },
          {
            id: 1,
            type: 'accident',
            title: 'Old crash',
            active: false,
            reportedAt: new Date('2026-11-01T09:00:00Z'),
            resolvedAt: new Date('2026-11-01T10:00:00Z'),
            user: null,
          },
        ]
      },
    },
  }
  const { listIncidentHistory } = createTrafficHandlers(db)
  const res = mockRes()
  await listIncidentHistory({ query: {} }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.count, 2)
  assert.equal(res.body.incidents[0].title, 'Recent crash')
  assert.equal(res.body.incidents[0].status, 'cleared')
  assert.equal(res.body.incidents[0].reporterName, 'Alex')
  assert.equal(res.body.incidents[1].reporterName, 'Anonymous')

  const badRes = mockRes()
  await listIncidentHistory({ query: { type: 'invalid' } }, badRes)
  assert.equal(badRes.statusCode, 400)
})

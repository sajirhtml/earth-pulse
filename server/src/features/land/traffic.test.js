// Unit tests for Land traffic flow & incident internal API handlers (no live MySQL required).
// Run from project root: node --test "server/src/features/land/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createTrafficHandlers,
  parseTypes,
  toSegmentFeature,
  validateIncidentInput,
} from './trafficController.js'

// Whatever .env says, these tests run with live traffic, except where they ask for the demo.
process.env.DEMO_TRAFFIC = 'false'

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

test('parseTypes keeps only allowed incident types', () => {
  assert.deepEqual(parseTypes('accident, roadworks,unknown,accident'), ['accident', 'roadworks'])
  assert.deepEqual(parseTypes('unknown'), [])
  assert.equal(parseTypes(''), null)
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

test('listTraffic requests live roads around the supplied location', async () => {
  let requestedLocation
  const provider = {
    getNearbyTraffic: async (latitude, longitude) => {
      requestedLocation = [latitude, longitude]
      return {
        state: 'live',
        features: [{ type: 'Feature', properties: { name: 'Nearby road' } }],
        updatedAt: '2026-12-24T12:00:00.000Z',
      }
    },
  }
  const { listTraffic } = createTrafficHandlers({}, provider)
  const res = mockRes()
  await listTraffic({ query: { lat: '23.8', lon: '90.4' } }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.type, 'FeatureCollection')
  assert.equal(res.body.features.length, 1)
  assert.equal(res.body.features[0].properties.name, 'Nearby road')
  assert.deepEqual(requestedLocation, [23.8, 90.4])
  assert.equal(res.body.state, 'live')
})

test('listTraffic does not return stored sample roads without a location', async () => {
  const { listTraffic } = createTrafficHandlers({}, {
    getNearbyTraffic: async () => assert.fail('provider should not run without coordinates'),
  })
  const res = mockRes()
  await listTraffic({ query: {} }, res)
  assert.equal(res.body.state, 'idle')
  assert.deepEqual(res.body.features, [])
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

test('listIncidentHistory returns cleared accidents without reporter names', async () => {
  const db = {
    landTrafficIncident: {
      findMany: async ({ where, orderBy, take, select }) => {
        assert.equal(where.active, false)
        assert.deepEqual(where.userId, { not: null })
        assert.equal(where.type, 'accident')
        assert.equal(orderBy.reportedAt, 'desc')
        assert.equal(take, 50)
        assert.equal('user' in select, false)
        assert.equal('userId' in select, false)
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
  assert.equal('reporterName' in res.body.incidents[0], false)
  assert.equal('reporterName' in res.body.incidents[1], false)
  assert.equal('user' in res.body.incidents[0], false)
  assert.equal('userId' in res.body.incidents[0], false)

  const badRes = mockRes()
  await listIncidentHistory({ query: { type: 'invalid' } }, badRes)
  assert.equal(badRes.statusCode, 400)
})

test('demo mode sends every stored road, says so, and never asks TomTom', async () => {
  process.env.DEMO_TRAFFIC = 'true'
  try {
    const db = {
      landRoadSegment: {
        findMany: async () => [
          { id: 1, name: 'Airport Road', status: 'free', speedKmh: 50, freeFlowKmh: 55, coordinates: [[90.4, 23.8], [90.41, 23.8]], updatedAt: new Date() },
        ],
      },
    }
    const { listTraffic } = createTrafficHandlers(db, { getNearbyTraffic: async () => assert.fail('asked TomTom') })
    for (const query of [{}, { lat: '51.5', lon: '-0.1' }]) {
      const res = mockRes()
      await listTraffic({ query }, res)
      assert.equal(res.body.state, 'demo')
      assert.equal(res.body.features.length, 1)
      assert.match(res.body.message, /demo/i)
    }
  } finally {
    process.env.DEMO_TRAFFIC = 'false'
  }
})

test('when TomTom fails, reported incidents still show and its error stays on the server', async () => {
  const db = { landTrafficIncident: { findMany: async () => [{ id: 5, userId: 2, type: 'jam', title: 'Jam' }] } }
  const fail = async () => { throw new Error('TomTom traffic: Developer Inactive') }
  const { listTraffic, listIncidents } = createTrafficHandlers(db, { getNearbyTraffic: fail, getNearbyIncidents: fail })
  const roads = mockRes()
  await listTraffic({ query: { lat: '23.8', lon: '90.4' } }, roads)
  assert.equal(roads.body.state, 'error')
  assert.doesNotMatch(roads.body.message, /Developer/)
  const incidents = mockRes()
  await listIncidents({ query: { lat: '23.8', lon: '90.4' } }, incidents)
  assert.deepEqual(incidents.body.incidents.map((item) => [item.id, item.source]), [[5, 'community']])
  assert.doesNotMatch(incidents.body.message, /Developer/)
})

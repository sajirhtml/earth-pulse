import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDailyBudget, createTomTomTrafficProvider, DAILY_LIMITS } from './liveTraffic.js'

test('nearby road traffic queries sampled roads around the requested location and caches the result', async () => {
  const calls = []
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'test-key',
    fetchImpl: async (url) => {
      calls.push(String(url))
      return new Response(JSON.stringify({
        flowSegmentData: {
          currentSpeed: 20,
          freeFlowSpeed: 40,
          frc: 'FRC2',
          coordinates: { coordinate: [{ longitude: 90.4, latitude: 23.8 }, { longitude: 90.401, latitude: 23.8 + calls.length / 1000 }] },
        },
      }))
    },
  })

  const [first, coalesced] = await Promise.all([
    provider.getNearbyTraffic(23.8, 90.4),
    provider.getNearbyTraffic(23.8, 90.4),
  ])
  const cached = await provider.getNearbyTraffic(23.8, 90.4)
  assert.equal(first.state, 'live')
  assert.equal(first.features.length, 5)
  assert.equal(first.features[0].properties.name, 'Main road')
  assert.equal(first.features[0].properties.status, 'heavy')
  assert.equal(calls.length, 5)
  assert.ok(calls.every((url) => new URL(url).pathname.endsWith('/flowSegmentData/relative0/10/json')))
  assert.equal(new URL(calls[0]).searchParams.get('point'), '23.8,90.4')
  assert.ok(calls.every((url) => new URL(url).searchParams.get('unit') === 'kmph'))
  assert.deepEqual(coalesced.features, first.features)
  assert.deepEqual(cached.features, first.features)
})

test('nearby incidents parses multiline geometry and incident details', async () => {
  let requestedUrl = ''
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'test-key',
    fetchImpl: async (url) => {
      requestedUrl = String(url)
      return new Response(JSON.stringify({
        incidents: [{
          geometry: { type: 'MultiLineString', coordinates: [[[90.41, 23.81], [90.42, 23.82]]] },
          properties: {
            id: 'incident-1',
            iconCategory: 1,
            magnitudeOfDelay: 3,
            from: 'North Road',
            events: [{ description: 'Collision reported' }],
            startTime: '2026-12-24T11:00:00Z',
          },
        }],
      }))
    },
  })

  const result = await provider.getNearbyIncidents(23.8, 90.4)
  assert.equal(result.state, 'live')
  assert.equal(result.incidents[0].id, 'tomtom-incident-1')
  assert.equal(result.incidents[0].type, 'accident')
  assert.equal(result.incidents[0].title, 'Collision reported')
  assert.deepEqual([result.incidents[0].longitude, result.incidents[0].latitude], [90.41, 23.81])
  const parsedUrl = new URL(requestedUrl)
  assert.equal(parsedUrl.pathname, '/traffic/services/5/incidentDetails')
  assert.ok(parsedUrl.searchParams.has('bbox'))
  assert.match(parsedUrl.searchParams.get('fields'), /events\{description\}/)
})

test('provider reports unavailable instead of inventing live traffic when no key exists', async () => {
  const provider = createTomTomTrafficProvider({ getApiKey: () => '' })
  assert.equal((await provider.getNearbyTraffic(23.8, 90.4)).state, 'unavailable')
  assert.equal((await provider.getNearbyIncidents(23.8, 90.4)).state, 'unavailable')
})

test('provider preserves a safe upstream error message for diagnosis', async () => {
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'test-key',
    fetchImpl: async () => new Response(JSON.stringify({
      detailedError: { message: 'Traffic Flow is not enabled for this key' },
    }), { status: 400 }),
  })
  await assert.rejects(
    () => provider.getNearbyTraffic(23.8, 90.4),
    /Traffic Flow is not enabled for this key/,
  )
})

test('a place without live traffic data is not called live', async () => {
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'test-key',
    fetchImpl: async () => new Response(JSON.stringify({
      detailedError: { message: 'Point too far from nearest existing segment.' },
    }), { status: 400 }),
  })
  const result = await provider.getNearbyTraffic(23.8, 90.4)
  assert.equal(result.state, 'unavailable')
  assert.deepEqual(result.features, [])
  assert.match(result.message, /no live traffic data/)
})

const road = (extra) => Response.json({
  flowSegmentData: {
    frc: 'FRC0',
    currentSpeed: 60,
    freeFlowSpeed: 60,
    coordinates: { coordinate: [{ longitude: 103.8, latitude: 1.3 }, { longitude: 103.81, latitude: 1.31 }] },
    ...extra,
  },
})

test('the same road found twice is shown once, and a closed road is not free-flowing', async () => {
  const provider = createTomTomTrafficProvider({ getApiKey: () => 'key', fetchImpl: async () => road({ roadClosure: true }) })
  const { features } = await provider.getNearbyTraffic(1.3, 103.8)
  assert.equal(features.length, 1)
  assert.equal(features[0].properties.status, 'congested')
  assert.equal(features[0].properties.name, 'Motorway (closed)')
})

test('people near each other share an answer, and TomTom never gets an exact position', async () => {
  const asked = []
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'key',
    fetchImpl: async (url) => { asked.push(new URL(url).searchParams.get('point')); return road() },
  })
  await provider.getNearbyTraffic(1.30123, 103.80321)
  await provider.getNearbyTraffic(1.29987, 103.79912)
  assert.equal(asked.length, 5)
  assert.equal(asked[0], '1.3,103.8')
})

test('nothing is asked once the daily limit is reached, and a failure is not repeated at once', async () => {
  let calls = 0
  let time = 0
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'key',
    now: () => time,
    canAskFlow: createDailyBudget(5),
    fetchImpl: async () => { calls += 1; throw new Error('fetch failed') },
  })
  await assert.rejects(() => provider.getNearbyTraffic(1.3, 103.8), /fetch failed/)
  await assert.rejects(() => provider.getNearbyTraffic(1.3, 103.8), /fetch failed/)
  assert.equal(calls, 5)
  time = 10 * 60 * 1000
  await assert.rejects(() => provider.getNearbyTraffic(1.3, 103.8), /daily limit/)
  assert.equal(calls, 5)
})

test('the daily limits stay under the free monthly allowance and start again each day', () => {
  assert.ok(DAILY_LIMITS.flow * 31 < 20000 && DAILY_LIMITS.routes * 31 < 20000 && DAILY_LIMITS.incidents * 31 < 2500)
  const reserve = createDailyBudget(2)
  const today = new Date('2026-12-31T10:00:00Z')
  assert.deepEqual([reserve(1, today), reserve(2, today), reserve(1, today), reserve(1, today)], [true, false, true, false])
  assert.equal(reserve(1, new Date('2027-01-01T00:00:01Z')), true)
})

test('incidents of a kind the app has no filter for are left out', async () => {
  const item = (id, iconCategory) => ({ geometry: { type: 'Point', coordinates: [103.8, 1.3] }, properties: { id, iconCategory, magnitudeOfDelay: 4 } })
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'key',
    fetchImpl: async () => Response.json({ incidents: [item('fog', 2), item('closed', 8), item('works', 9)] }),
  })
  const { incidents } = await provider.getNearbyIncidents(1.3, 103.8)
  assert.deepEqual(incidents.map((i) => [i.type, i.severity]), [['road_closed', 'high'], ['roadworks', 'low']])
})
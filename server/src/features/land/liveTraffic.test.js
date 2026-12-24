import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTomTomTrafficProvider } from './liveTraffic.js'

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
          roadName: 'Local road',
          coordinates: { coordinate: [{ longitude: 90.4, latitude: 23.8 }, { longitude: 90.401, latitude: 23.801 }] },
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
  assert.equal(first.features[0].properties.name, 'Local road')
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

test('provider reports live with no roads when all sample points lack nearby flow segments', async () => {
  const provider = createTomTomTrafficProvider({
    getApiKey: () => 'test-key',
    fetchImpl: async () => new Response(JSON.stringify({
      detailedError: { message: 'Point too far from nearest existing segment.' },
    }), { status: 400 }),
  })
  const result = await provider.getNearbyTraffic(23.8, 90.4)
  assert.equal(result.state, 'live')
  assert.deepEqual(result.features, [])
  assert.match(result.message, /No mapped road segments/)
})
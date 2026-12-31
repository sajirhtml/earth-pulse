import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRouteHandler } from './routeController.js'

const PLACES = [
  { id: 1, userId: 7, name: 'Campus', latitude: 23.7726, longitude: 90.4253 },
  { id: 2, userId: 7, name: 'Mirpur 10', latitude: 23.8069, longitude: 90.3687 },
]

/** The route between the two places when TomTom answers with this line. */
async function plan(line) {
  const planRoute = createRouteHandler({
    db: {
      landPlace: { findUnique: async ({ where }) => PLACES.find((place) => place.id === where.id) },
      landRoadSegment: { findMany: async () => [] },
    },
    getTomTomKey: () => 'key',
    reserveRequest: () => true,
    hasLiveTraffic: async () => true,
    fetchImpl: async () => Response.json({
      routes: [{
        summary: { lengthInMeters: 1900, travelTimeInSeconds: 60, trafficDelayInSeconds: 0 },
        legs: [{ points: line.map(([longitude, latitude]) => ({ latitude, longitude })) }],
      }],
    }),
  })
  let answer
  await planRoute({ query: { from: '1', to: '2' }, user: { id: 7 } }, { json: (body) => { answer = body.route } })
  return answer
}

test('a TomTom route that starts and ends at the places is used', async () => {
  const route = await plan([[90.4254, 23.7727], [90.3688, 23.807]])
  assert.equal(route.provider, 'tomtom')
  assert.equal(route.liveTraffic, true)
})

test('a TomTom route that starts kilometres away is replaced by an estimate', async () => {
  const route = await plan([[90.4, 23.79], [90.3688, 23.807]])
  assert.equal(route.provider, 'estimate')
  assert.equal(route.liveTraffic, false)
  assert.ok(route.distanceMeters > 6900, `${route.distanceMeters} m`)
})

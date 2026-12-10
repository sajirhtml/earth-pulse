import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'

const realFetch = globalThis.fetch
let calls
let upstream
// Requests to our own server go through; requests to the aircraft feeds are faked.
globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  calls.push(String(url))
  return upstream(String(url))
}
const answer = (body) => Promise.resolve(new Response(JSON.stringify(body)))

let server
before(async () => { server = await startServer() })
after(() => { globalThis.fetch = realFetch; return server.close() })
beforeEach(() => { calls = []; upstream = () => answer({ aircraft: [{ hex: 'abc' }] }) })

const get = (query) => request(server.url, 'GET', `/api/air/aircraft?${query}`)

test('returns aircraft and which feed they came from, and reuses the answer', async () => {
  const first = await get('lat=23.8&lon=90.4&radius=100')
  assert.deepEqual(first.body, { source: 'adsb.fi', aircraft: [{ hex: 'abc' }] })
  await get('lat=23.8&lon=90.4&radius=100')
  assert.equal(calls.length, 1)
})

test('visitors looking at nearly the same place share one request', async () => {
  await get('lat=33.801&lon=70.412&radius=100')
  await get('lat=33.774&lon=70.388&radius=90') // a few km away, slightly different screen
  assert.equal(calls.length, 1)
  // The shared circle is centred on a half-degree grid and widened to still cover both.
  assert.equal(calls[0], 'https://opendata.adsb.fi/api/v2/lat/34/lon/70.5/dist/125')
})

test('the widened circle never exceeds the feeds\' 250 limit', async () => {
  await get('lat=-40&lon=-40&radius=240')
  assert.match(calls[0], /\/dist\/250$/)
})

test('falls back to adsb.lol', async () => {
  upstream = (url) => url.includes('adsb.fi')
    ? Promise.resolve(new Response('busy', { status: 429 }))
    : answer({ ac: [{ hex: 'def' }] })
  const res = await get('lat=10&lon=10&radius=100')
  assert.deepEqual(res.body, { source: 'adsb.lol', aircraft: [{ hex: 'def' }] })
})

test('502 when both feeds fail, and the failure is not cached', async () => {
  upstream = () => Promise.reject(new Error('offline'))
  assert.equal((await get('lat=20&lon=20&radius=100')).status, 502)
  assert.equal((await get('lat=20&lon=20&radius=100')).status, 502)
  assert.equal(calls.length, 4)
})

test('bad input gets 400 and never reaches the feeds', async () => {
  for (const query of ['', 'lat=abc&lon=1&radius=5', 'lat=&lon=0&radius=5', 'lat=91&lon=0&radius=5',
    'lat=0&lon=181&radius=5', 'lat=0&lon=0&radius=0', 'lat=0&lon=0&radius=251']) {
    assert.equal((await get(query)).status, 400, query)
  }
  assert.equal(calls.length, 0)
})

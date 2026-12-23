// Run with: node --test "src/shared/map/*.test.js"
import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createOrbit } from './orbit.js'

// As much of a browser as this needs
let isWide = true
globalThis.window = { matchMedia: (query) => ({ matches: query.includes('min-width') && isWide }) }
globalThis.document = {}
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '384px' })

const LANDING = { center: { lng: 90, lat: 24 }, zoom: 6.2, bearing: 0, pitch: 0 }

// Moves like MapLibre's map: a new flight first ends the one that is still going on, which then
// says "moveend" from wherever it had got to.
class FakeMap extends EventEmitter {
  camera = { center: { lng: 40, lat: 32 }, zoom: 1.3, bearing: 0, pitch: 0, padding: { top: 0, right: 0, bottom: 0, left: 0 } }
  flight = null

  getCenter() { return this.camera.center }
  getZoom() { return this.camera.zoom }
  getBearing() { return this.camera.bearing }
  getPitch() { return this.camera.pitch }
  getContainer() { return { clientHeight: 900 } }
  getVerticalFieldOfView() { return 36.87 }

  flyTo(options) {
    this.stop()
    this.flight = options
  }
  easeTo(options) { this.flyTo(options) }
  stop() {
    if (!this.flight) return
    const { zoom } = this.flight
    this.flight = null
    this.camera.zoom = (this.camera.zoom + zoom) / 2
    this.emit('moveend')
  }
  finish() {
    for (const part of Object.keys(this.camera)) this.camera[part] = this.flight[part] ?? this.camera[part]
    this.flight = null
    this.emit('moveend')
  }
}

let map, orbit, arrivals
beforeEach(() => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout'] })
  isWide = true
  map = new FakeMap()
  arrivals = 0
  orbit = createOrbit(map, LANDING, () => { arrivals += 1 })
})
const landFirst = () => {
  orbit.land()
  map.finish()
}
const place = () => {
  const { zoom, bearing, pitch, padding } = map.camera
  return { zoom, bearing, pitch, right: padding.right, top: padding.top }
}

test('the app opens with a landing', () => {
  assert.equal(orbit.isUp(), true)
  landFirst()
  assert.deepEqual(map.camera.center, LANDING.center)
  assert.deepEqual(place(), { zoom: 6.2, bearing: 0, pitch: 0, right: 404, top: 0 })
  assert.equal(orbit.isUp(), false)
})

test('the cards may come in before the first landing is over', () => {
  orbit.land()
  mock.timers.tick(1700)
  assert.equal(arrivals, 0)
  mock.timers.tick(100)
  assert.equal(arrivals, 1)
  assert.equal(orbit.isUp(), true)
})

test('closing a page goes back to where the map was', () => {
  landFirst()
  Object.assign(map.camera, { center: { lng: 13, lat: 52 }, zoom: 9.5, bearing: 30, pitch: 45 })
  const before = place()
  orbit.lift()
  map.finish()
  assert.equal(orbit.isUp(), true)
  assert.ok(map.camera.zoom < 4)
  assert.equal(map.camera.pitch, 0)
  orbit.land()
  map.finish()
  assert.deepEqual(place(), before)
  assert.deepEqual(map.camera.center, { lng: 13, lat: 52 })
})

test('the camera hardly moves in the first moments, while the page appears or goes', () => {
  const share = (ms) => map.flight.easing(ms / map.flight.duration)
  landFirst()
  orbit.lift()
  assert.ok(share(200) < 0.05)
  map.finish()
  orbit.land()
  assert.ok(share(200) < 0.05)
})

test('turning around halfway, up or down, never changes where it lands', () => {
  landFirst()
  const before = place()
  for (let i = 0; i < 3; i++) {
    orbit.lift()
    orbit.land()
  }
  orbit.lift()
  map.finish()
  orbit.land()
  orbit.lift()
  orbit.land()
  assert.equal(orbit.isUp(), true)
  map.finish()
  assert.deepEqual(place(), before)
  assert.equal(orbit.isUp(), false)
})

test('a page opened during the first landing still leads back to the landing', () => {
  orbit.land()
  orbit.lift()
  map.finish()
  orbit.land()
  map.finish()
  assert.equal(map.camera.zoom, 6.2)
  assert.deepEqual(map.camera.center, LANDING.center)
})

test('dragging the map ends the landing there', () => {
  orbit.land()
  map.stop()
  assert.equal(orbit.isUp(), false)
  assert.equal(arrivals, 1)
  const { zoom } = map.camera
  orbit.lift()
  map.finish()
  orbit.land()
  map.finish()
  assert.equal(map.camera.zoom, zoom)
})

test('on narrow screens a page opens without moving the globe or stopping a landing', () => {
  isWide = false
  orbit.land()
  const opening = map.flight
  orbit.lift()
  orbit.land()
  assert.equal(map.flight, opening)
  map.finish()
  orbit.lift()
  orbit.land()
  assert.equal(map.flight, null)
  assert.deepEqual(place(), { zoom: 6.2, bearing: 0, pitch: 0, right: 0, top: 0 })
})

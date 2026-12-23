import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawSpace, edgeRadius, zoomForEdge } from './space.js'

// MapLibre's own field of view. On a screen 900 px high it puts the camera 1350 px away.
const FOV = 36.87
const view = { zoom: 1.3, lat: 31.8, height: 900, fov: FOV }

test('the edge of the globe is where the line of sight just touches it', () => {
  // Worked out by hand: the globe's radius is 236 px and its centre 1350 + 236 px away
  assert.ok(Math.abs(edgeRadius(view) - 203.2) < 0.5)
})

test('one zoom level makes the globe bigger, but less than twice as big, because it also comes closer', () => {
  const growth = edgeRadius({ ...view, zoom: 2.3 }) / edgeRadius(view)
  assert.ok(growth > 1.7 && growth < 2)
})

test('away from the equator the same zoom means a bigger globe', () => {
  assert.ok(edgeRadius({ ...view, lat: 60 }) > edgeRadius({ ...view, lat: 0 }))
})

test('zoomForEdge finds the zoom that gives an edge', () => {
  for (const zoom of [1, 2.4, 3.2, 5]) {
    for (const lat of [-45, 0, 23.8]) {
      const edge = edgeRadius({ ...view, zoom, lat })
      assert.ok(Math.abs(zoomForEdge({ ...view, edge, lat }) - zoom) < 1e-9)
    }
  }
})

// An error while the camera moves would freeze MapLibre for good.
test('it draws nothing while the globe has no size, for example when it is hidden', () => {
  const canvas = { getContext: () => ({}) } // drawing on this fails
  const listeners = {}
  const map = {
    getContainer: () => ({ clientWidth: 0, clientHeight: 0 }),
    getCenter: () => ({ lng: 90, lat: 24 }),
    getZoom: () => 2,
    getVerticalFieldOfView: () => 37,
    project: () => ({ x: 0, y: 0 }),
    on: (name, listener) => { listeners[name] = listener },
  }
  drawSpace(canvas, map)
  listeners.move()
})

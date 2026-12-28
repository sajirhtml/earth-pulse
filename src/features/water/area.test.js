// Tests for the area the ship layer asks for. Run from the project root:
//   node --test "src/features/water/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { viewBox } from './area.js'

// What the map gives us: the edges of the view, in degrees.
const view = (south, west, north, east) => ({
  getSouth: () => south,
  getWest: () => west,
  getNorth: () => north,
  getEast: () => east,
})

// Open Waters refuses anything over 100 square degrees, however little.
function assertAllowed(bbox) {
  const [south, west, north, east] = bbox.split(',').map(Number)
  const area = (north - south) * (east - west)
  assert.ok(area <= 100, `${bbox} covers ${area.toFixed(3)} square degrees`)
}

test('the box that Open Waters refused at 1600x1000 is made smaller', () => {
  assertAllowed(viewBox(view(19.696, 85.572, 27.204, 98.893)))
})

test('a view just under the limit does not go over it by rounding', () => {
  assertAllowed(viewBox(view(19.69627, 85.57247, 27.20373, 98.89253)))
})

test('views of every shape stay within the limit', () => {
  for (let width = 0.5; width <= 360; width += 0.37) {
    for (const height of [0.4, 3.3, 7.507, 12.1, 60, 170]) {
      assertAllowed(viewBox(view(-height / 2, -width / 2, height / 2, width / 2)))
    }
  }
})

test('a large view is shrunk around its centre', () => {
  const [south, west, north, east] = viewBox(view(10, 70, 40, 110)).split(',').map(Number)
  assert.ok(Math.abs((south + north) / 2 - 25) < 0.001)
  assert.ok(Math.abs((west + east) / 2 - 90) < 0.001)
})

test('a small view is asked for as it is', () => {
  assert.equal(viewBox(view(22, 90, 24, 93)), '22.000,90.000,24.000,93.000')
})

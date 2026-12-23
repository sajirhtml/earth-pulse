// Tests for the height maps behind the icons on the globe. Run from the project root:
//   node --test "src/shared/map/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { outlineDistances } from './distances.js'

const SIZE = 12
// A shape that covers columns 4 to 7 completely, and column 8 for a part
const strip = (part) =>
  Array.from({ length: SIZE * SIZE }, (_, index) => {
    const x = index % SIZE
    return x >= 4 && x <= 7 ? 1 : x === 8 ? part : 0
  })
const row = (cover) => [...outlineDistances(cover, SIZE, 3)].slice(5 * SIZE, 6 * SIZE)

test('distances are positive inside the shape and negative outside, up to the reach', () => {
  // The outline runs between two pixels, so the ones next to it are half a pixel away
  assert.deepEqual(row(strip(0)), [-3, -2.5, -1.5, -0.5, 0.5, 1.5, 1.5, 0.5, -0.5, -1.5, -2.5, -3])
})

test('a pixel the shape covers for a part says where in it the outline runs', () => {
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual}, not ${expected}`)
  const mostly = row(strip(0.8)) // the outline is 0.3 past the middle of column 8
  near(mostly[8], 0.3)
  near(mostly[7], 1.3)
  near(mostly[9], -0.7)
  const barely = row(strip(0.2)) // 0.3 before the middle
  near(barely[8], -0.3)
  near(barely[7], 0.7)
  near(barely[9], -1.3)
})

test('with nothing drawn, everything is far outside', () => {
  assert.ok(outlineDistances(new Array(SIZE * SIZE).fill(0), SIZE, 3).every((distance) => distance === -3))
})

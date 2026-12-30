// Tests for what the alert card says about the selected aircraft. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deriveAlert } from './aircraft.js'

// In the air at 900 m. Vertical rates are in metres per second.
const alertFor = (change) => {
  const plane = {
    icao24: 'ABC123',
    callsign: 'TEST1',
    altitude: 900,
    speed: 100,
    heading: 90,
    verticalRate: 0,
    onGround: false,
    squawk: null,
    ...change,
  }
  return deriveAlert([plane], plane)
}

test('a climbing plane is called climbing, not cruising', () => {
  const { level, title, hint } = alertFor({ verticalRate: 5.85 })
  assert.equal(level, 'nominal')
  assert.match(title, /climbing.* 900 m/)
  assert.doesNotMatch(title, /cruising/)
  assert.match(hint, /climbing 351 m\/min/)
})

test('a descending plane is called descending, not cruising', () => {
  const { level, title, hint } = alertFor({ verticalRate: -5 })
  assert.equal(level, 'nominal')
  assert.match(title, /descending.* 900 m/)
  assert.doesNotMatch(title, /cruising/)
  assert.match(hint, /descending 300 m\/min/)
})

test('a level plane is still called cruising while its rate wobbles a little', () => {
  for (const verticalRate of [0, 1.3, -1.3]) {
    const { title, hint } = alertFor({ verticalRate })
    assert.match(title, /cruising/, `title at ${verticalRate} m/s`)
    assert.match(hint, /level/, `hint at ${verticalRate} m/s`)
  }
})

test('a plane that sends no vertical rate is not said to be level', () => {
  for (const verticalRate of [null, undefined]) {
    const { title, hint } = alertFor({ verticalRate })
    assert.match(title, / 900 m/)
    assert.doesNotMatch(title, /cruising|climbing|descending/)
    assert.doesNotMatch(hint, /level|climbing|descending|NaN/)
  }
})

test('a fast descent at low altitude is still a warning', () => {
  assert.equal(alertFor({ verticalRate: -12 }).level, 'warning')
})

test('a plane on the ground is not called descending by the last rate it sent', () => {
  const { title } = alertFor({ onGround: true, altitude: 0, verticalRate: -5 })
  assert.match(title, /on the ground/)
})

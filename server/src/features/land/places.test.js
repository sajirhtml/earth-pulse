import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validatePlaceInput } from './placesController.js'

test('validatePlaceInput accepts supported place categories and defaults older clients to other', () => {
  const home = validatePlaceInput({
    name: ' Home ',
    category: 'HOME',
    latitude: 23.8,
    longitude: 90.4,
  })
  assert.deepEqual(home.data, {
    name: 'Home',
    category: 'home',
    latitude: 23.8,
    longitude: 90.4,
  })

  const other = validatePlaceInput({ name: 'Campus', latitude: 23.8, longitude: 90.4 })
  assert.equal(other.data.category, 'other')
})

test('validatePlaceInput rejects unknown place categories', () => {
  const result = validatePlaceInput({
    name: 'Cafe',
    category: 'cafe',
    latitude: 23.8,
    longitude: 90.4,
  })
  assert.match(result.error, /place type/)
})

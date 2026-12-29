import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areMapFeatureClicksSuppressed, suppressMapFeatureClicks } from './mapHooks.js'

test('drawing modes suppress feature clicks until every active mode releases them', () => {
  const map = {}
  const stopDrawing = suppressMapFeatureClicks(map)
  const stopOtherInteraction = suppressMapFeatureClicks(map)

  assert.equal(areMapFeatureClicksSuppressed(map), true)
  stopDrawing()
  assert.equal(areMapFeatureClicksSuppressed(map), true)
  stopOtherInteraction()
  assert.equal(areMapFeatureClicksSuppressed(map), false)
  stopOtherInteraction()
  assert.equal(areMapFeatureClicksSuppressed(map), false)
})

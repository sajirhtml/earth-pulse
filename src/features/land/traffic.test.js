// Unit tests for Land road traffic helpers, incident filtering, and GeoJSON builders.
// Run from project root: node --test "src/features/land/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildIncidentGeoJson,
  buildTrafficGeoJson,
  countIncidentsByType,
  defaultIncidentFilter,
  feedStateOf,
  filterIncidents,
  incidentReportDistanceError,
  roadCenter,
  statusColor,
  statusLabel,
} from './traffic.js'

test('only roads with live speeds are called live', () => {
  assert.equal(feedStateOf('live'), 'live')
  assert.equal(feedStateOf('unavailable'), 'demo')
  assert.equal(feedStateOf('demo'), 'demo')
  assert.equal(feedStateOf('error'), 'error')
  assert.equal(feedStateOf(undefined), 'demo')
})

const SAMPLE_SEGMENTS = [
  {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: [[90.4, 23.8], [90.41, 23.81], [90.42, 23.82]] },
    properties: { id: 1, name: 'Airport Road', status: 'free', speedKmh: 52, freeFlowKmh: 60 },
  },
  {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: [[90.38, 23.75], [90.39, 23.76]] },
    properties: { id: 2, name: 'Mirpur Road', status: 'congested', speedKmh: 9, freeFlowKmh: 45 },
  },
]

const SAMPLE_INCIDENTS = [
  { id: 10, type: 'accident', title: 'Collision', severity: 'high', roadName: 'Airport Road', latitude: 23.81, longitude: 90.41 },
  { id: 11, type: 'roadworks', title: 'Drainage work', severity: 'moderate', roadName: 'Pragati Sarani', latitude: 23.79, longitude: 90.42 },
]

test('buildTrafficGeoJson attaches status colors, labels, and selection flags', () => {
  const fc = buildTrafficGeoJson(SAMPLE_SEGMENTS, 2)
  assert.equal(fc.features.length, 2)
  assert.equal(fc.features[0].properties.color, statusColor('free'))
  assert.equal(fc.features[0].properties.statusLabel, statusLabel('free'))
  assert.equal(fc.features[0].properties.selected, false)
  assert.equal(fc.features[1].properties.color, statusColor('congested'))
  assert.equal(fc.features[1].properties.selected, true)
})

test('filterIncidents, countIncidentsByType, and buildIncidentGeoJson respect active filters', () => {
  const all = defaultIncidentFilter()
  assert.equal(filterIncidents(SAMPLE_INCIDENTS, all).length, 2)

  const counts = countIncidentsByType(SAMPLE_INCIDENTS)
  assert.equal(counts.accident, 1)
  assert.equal(counts.roadworks, 1)
  assert.equal(counts.road_closed, 0)

  const onlyAccidents = new Set(['accident'])
  const fc = buildIncidentGeoJson(SAMPLE_INCIDENTS, onlyAccidents, 10)
  assert.equal(fc.features.length, 1)
  assert.deepEqual(fc.features[0].geometry.coordinates, [90.41, 23.81])
  assert.equal(fc.features[0].properties.selected, true)
})

test('roadCenter returns midpoint of LineString segment', () => {
  assert.deepEqual(roadCenter(SAMPLE_SEGMENTS[0]), [90.41, 23.81])
  assert.equal(roadCenter(null), null)
})

test('incident reports must be within 5 km of the user', () => {
  const userCoords = [90.4, 23.8]
  assert.equal(incidentReportDistanceError([90.41, 23.8], userCoords), '')
  assert.equal(
    incidentReportDistanceError([90.46, 23.8], userCoords),
    'Move the map to within 5 km of you before reporting.',
  )
  assert.match(incidentReportDistanceError([90.4, 23.8], null), /location is needed/)
})

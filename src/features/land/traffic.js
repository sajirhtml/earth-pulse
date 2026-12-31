// Pure helpers for Land road traffic flow & incident display and filtering.
import { distanceMetres } from './location.js'

export const INCIDENT_REPORT_RADIUS_METRES = 5000

export function incidentReportDistanceError(reportCoords, userCoords) {
  if (!userCoords) return 'Your location is needed to verify the report distance.'
  if (!reportCoords) return 'Pan the map or allow location before reporting an incident.'
  if (distanceMetres(userCoords, reportCoords) > INCIDENT_REPORT_RADIUS_METRES) {
    return 'Move the map to within 5 km of you before reporting.'
  }
  return ''
}

/**
 * What the server says about the roads -> what Land shows. Only roads with live speeds are 'live':
 * without a key, or where TomTom has no traffic, it's 'demo', which reads as "Not live".
 */
export function feedStateOf(state) {
  return ['live', 'error', 'idle'].includes(state) ? state : 'demo'
}

export const FLOW_STATUSES = [
  { id: 'free', label: 'Free flow', color: '#4cd964' },
  { id: 'moderate', label: 'Moderate', color: '#f5b942' },
  { id: 'heavy', label: 'Heavy', color: '#e67e22' },
  { id: 'congested', label: 'Congested', color: '#e2685c' },
]

export const INCIDENT_TYPES = [
  { id: 'accident', label: 'Accidents', color: '#e2685c' },
  { id: 'road_closed', label: 'Road closed', color: '#f59e0b' },
  { id: 'roadworks', label: 'Roadworks', color: '#d9a35f' },
  { id: 'jam', label: 'Congestion', color: '#f97316' },
  { id: 'flooding', label: 'Flooding', color: '#38bdf8' },
]

const STATUS_COLOR = new Map(FLOW_STATUSES.map((item) => [item.id, item.color]))
const STATUS_LABEL = new Map(FLOW_STATUSES.map((item) => [item.id, item.label]))
const INCIDENT_META = new Map(INCIDENT_TYPES.map((item) => [item.id, item]))

/** Default filter state: all incident types enabled. */
export function defaultIncidentFilter() {
  return new Set(INCIDENT_TYPES.map((item) => item.id))
}

export function statusColor(status) {
  return STATUS_COLOR.get(status) ?? '#94a3b8'
}

export function statusLabel(status) {
  return STATUS_LABEL.get(status) ?? 'Unknown'
}

export function incidentMeta(type) {
  return INCIDENT_META.get(type) ?? { id: type, label: 'Incident', color: '#94a3b8' }
}

/** Add color, label, and selection flags to road segment features from /api/land/traffic. */
export function buildTrafficGeoJson(features, selectedRoadId, showFlow = true) {
  if (!Array.isArray(features) || features.length === 0) {
    return { type: 'FeatureCollection', features: [] }
  }
  return {
    type: 'FeatureCollection',
    features: features.map((feature) => {
      const props = feature.properties ?? {}
      return {
        ...feature,
        properties: {
          ...props,
          color: statusColor(props.status),
          statusLabel: statusLabel(props.status),
          selected: String(props.id) === String(selectedRoadId),
          showFlow: Boolean(showFlow),
        },
      }
    }),
  }
}

/** Filter incident rows by enabled category ids. */
export function filterIncidents(incidents, enabledTypes) {
  if (!Array.isArray(incidents)) return []
  return incidents.filter((item) => enabledTypes.has(item.type))
}

/** Count incidents per type across the loaded list. */
export function countIncidentsByType(incidents) {
  const counts = Object.fromEntries(INCIDENT_TYPES.map((item) => [item.id, 0]))
  if (!Array.isArray(incidents)) return counts
  for (const item of incidents) {
    if (item?.type in counts) counts[item.type] += 1
  }
  return counts
}

/** Build GeoJSON Point FeatureCollection for filtered incidents on the map. */
export function buildIncidentGeoJson(incidents, enabledTypes, selectedIncidentId) {
  const filtered = filterIncidents(incidents, enabledTypes)
  return {
    type: 'FeatureCollection',
    features: filtered.map((item) => {
      const meta = incidentMeta(item.type)
      return {
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [item.longitude, item.latitude],
        },
        properties: {
          id: item.id,
          type: item.type,
          typeLabel: meta.label,
          title: item.title,
          severity: item.severity,
          roadName: item.roadName || '',
          color: meta.color,
          selected: String(item.id) === String(selectedIncidentId),
        },
      }
    }),
  }
}

/** Pick the midpoint [lng, lat] of a LineString road segment for flying/labeling. */
export function roadCenter(feature) {
  const coords = feature?.geometry?.coordinates
  if (!Array.isArray(coords) || coords.length === 0) return null
  return coords[Math.floor(coords.length / 2)]
}

const EDGE_BUFFER = 0.15

function onSegment(point, start, end) {
  const cross = (point[1] - start[1]) * (end[0] - start[0]) - (point[0] - start[0]) * (end[1] - start[1])
  if (Math.abs(cross) > 1e-9) return false
  const dot = (point[0] - start[0]) * (end[0] - start[0]) + (point[1] - start[1]) * (end[1] - start[1])
  if (dot < 0) return false
  const length = (end[0] - start[0]) ** 2 + (end[1] - start[1]) ** 2
  return dot <= length
}

export function pointInPolygon(point, corners) {
  let inside = false
  for (let index = 0, previous = corners.length - 1; index < corners.length; previous = index, index += 1) {
    const start = corners[previous]
    const end = corners[index]
    if (onSegment(point, start, end)) return true
    const crosses = (start[1] > point[1]) !== (end[1] > point[1])
    if (crosses && point[0] < ((end[0] - start[0]) * (point[1] - start[1])) / (end[1] - start[1]) + start[0]) {
      inside = !inside
    }
  }
  return inside
}

export function boundsFor(corners) {
  const longitudes = corners.map(([longitude]) => longitude)
  const latitudes = corners.map(([, latitude]) => latitude)
  const bounds = [
    Math.max(-90, Math.min(...latitudes) - EDGE_BUFFER),
    Math.max(-180, Math.min(...longitudes) - EDGE_BUFFER),
    Math.min(90, Math.max(...latitudes) + EDGE_BUFFER),
    Math.min(180, Math.max(...longitudes) + EDGE_BUFFER),
  ].map((value) => Number(value.toFixed(3)))
  if ((bounds[2] - bounds[0]) * (bounds[3] - bounds[1]) > 100) {
    throw new Error("The zone must fit within the AIS provider's 100-square-degree coverage limit")
  }
  return bounds
}

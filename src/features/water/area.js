// Open Waters refuses a box over 100 square degrees. Rounding the corners can make a box a little
// larger, so stop just short of that.
const MAX_AREA = 99

/** The area to ask ships for, as "south,west,north,east": the view, or its middle if it's too large. */
export function viewBox(bounds) {
  let south = Math.max(-85, bounds.getSouth())
  let north = Math.min(85, bounds.getNorth())
  let west = Math.max(-180, bounds.getWest())
  let east = Math.min(180, bounds.getEast())
  const centerLat = (south + north) / 2
  const centerLon = (west + east) / 2
  let height = Math.max(0.1, north - south)
  let width = Math.max(0.1, east - west)
  const area = width * height
  if (area > MAX_AREA) {
    const scale = Math.sqrt(MAX_AREA / area)
    width *= scale
    height *= scale
    south = centerLat - height / 2
    north = centerLat + height / 2
    west = centerLon - width / 2
    east = centerLon + width / 2
  }
  return [south, west, north, east].map((number) => number.toFixed(3)).join(',')
}

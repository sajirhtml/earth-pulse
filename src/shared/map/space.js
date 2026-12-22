// What's behind the globe: stars, light on its edge and a ring with the compass directions.
// MapLibre leaves everything outside the globe see-through, so a canvas behind it shows.

const TILE = 512 // px, the size MapLibre's zoom levels count in: at zoom 0 the whole world is this wide
const STARS = 500
const DEGREES = Math.PI / 180

/*
 * Seen from the side:
 *
 *   camera ------ c ------ surface --- R --- middle of the globe
 *
 * c is how far away the camera is, R the globe's radius, both in pixels. The edge we see is where
 * a line from the camera just touches the globe. That line, R and the c + R in between make a
 * right-angled triangle, which gives the edge on the screen: c · R / √(c² + 2cR).
 */
const cameraDistance = ({ height, fov }) => height / 2 / Math.tan((fov / 2) * DEGREES)

/** How far the edge of the globe is from its middle on the screen, in pixels. */
export function edgeRadius({ zoom, lat, height, fov }) {
  const c = cameraDistance({ height, fov })
  const R = (TILE * 2 ** zoom) / (2 * Math.PI * Math.cos(lat * DEGREES))
  return (c * R) / Math.sqrt(c * c + 2 * c * R)
}

/** The other way round: the zoom that puts the edge `edge` pixels from the middle. */
export function zoomForEdge({ edge, lat, height, fov }) {
  const c = cameraDistance({ height, fov })
  const k = (edge / c) ** 2
  const R = c * (k + Math.sqrt(k * k + k))
  return Math.log2((R * 2 * Math.PI * Math.cos(lat * DEGREES)) / TILE)
}

const makeStars = () =>
  Array.from({ length: STARS }, () => ({
    x: Math.random(), // where it is in the sky, from 0 to 1
    y: Math.random(),
    // The sky goes round this many times while the globe goes round once. Whole numbers, so
    // nothing jumps at the date line; different ones, so some stars look further away.
    turns: 2 + Math.floor(Math.random() * 3),
    size: 0.7 + Math.random() ** 3 * 1.4, // mostly small ones
    light: 0.2 + Math.random() * 0.6,
  }))

const fraction = (value) => value - Math.floor(value)

function paintStars(ctx, stars, { lng, lat }, sky) {
  ctx.fillStyle = '#dcebec'
  for (const { x, y, turns, size, light } of stars) {
    ctx.globalAlpha = light
    ctx.fillRect(
      (fraction(x + (turns * lng) / 360) - 0.5) * sky,
      (fraction(y - (turns * lat) / 360) - 0.5) * sky,
      size,
      size,
    )
  }
}

// Air catching light around the edge, more of it at the top left, where the glass has its light too.
function paintGlow(ctx, edge) {
  const reach = edge * 1.3
  ctx.save()
  // Only outside the globe, so there is no bright disc before the globe itself has loaded
  ctx.beginPath()
  ctx.arc(0, 0, reach, 0, 2 * Math.PI)
  ctx.arc(0, 0, edge * 0.99, 0, 2 * Math.PI, true)
  ctx.clip()
  for (const [shift, light] of [[0, 0.34], [edge * 0.07, 0.34]]) {
    const glow = ctx.createRadialGradient(-shift, -shift, edge * 0.98, -shift, -shift, edge * 1.18)
    glow.addColorStop(0, `rgba(111, 194, 201, ${light})`)
    glow.addColorStop(0.3, `rgba(111, 194, 201, ${light * 0.35})`)
    glow.addColorStop(1, 'rgba(111, 194, 201, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(-reach, -reach, 2 * reach, 2 * reach)
  }
  ctx.restore()
}

function paintRing(ctx, edge, bearing) {
  const ring = edge * 1.05 + 10
  ctx.strokeStyle = 'rgba(205, 230, 232, .42)'
  ctx.lineWidth = 1
  ctx.setLineDash([3, 4])
  ctx.beginPath()
  ctx.arc(0, 0, ring, 0, 2 * Math.PI)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.fillStyle = 'rgba(205, 230, 232, .75)'
  ctx.font = '500 11px "Geist Mono", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.beginPath()
  for (const [index, name] of ['N', '', 'E', '', 'S', '', 'W', ''].entries()) {
    const angle = (index * 45 - bearing - 90) * DEGREES // canvas angles start at 3 o'clock
    const [x, y] = [Math.cos(angle), Math.sin(angle)]
    const half = name ? 7 : 4
    ctx.moveTo(x * (ring - half), y * (ring - half))
    ctx.lineTo(x * (ring + half), y * (ring + half))
    if (name) ctx.fillText(name, x * (ring + 19), y * (ring + 19))
  }
  ctx.stroke()
}

/** Keeps `canvas`, which lies behind the map and is as big, in step with the camera. */
export function drawSpace(canvas, map) {
  const ctx = canvas.getContext('2d')
  const stars = makeStars()
  let isEmpty = true

  const draw = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    const center = map.getCenter()
    const middle = map.project(center) // not the middle of the screen: the side panel takes some of it
    const edge = edgeRadius({ zoom: map.getZoom(), lat: center.lat, height, fov: map.getVerticalFieldOfView() })
    const corner = Math.hypot(Math.max(middle.x, width - middle.x), Math.max(middle.y, height - middle.y))

    // Zoomed in, the globe fills the screen and there is nothing to draw.
    const isCovered = edge > corner
    if (isCovered && isEmpty) return
    isEmpty = isCovered

    const scale = window.devicePixelRatio
    const [pixelsWide, pixelsHigh] = [Math.round(width * scale), Math.round(height * scale)]
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh
    ctx.reset()
    if (isCovered) return

    ctx.setTransform(scale, 0, 0, scale, middle.x * scale, middle.y * scale)
    ctx.save()
    ctx.rotate(-map.getBearing() * DEGREES)
    paintStars(ctx, stars, center, 2 * corner)
    ctx.restore()
    // Tilted, the globe's outline is no longer a circle around the middle, so these fade out
    ctx.globalAlpha = Math.max(0, 1 - map.getPitch() / 20)
    paintGlow(ctx, edge)
    paintRing(ctx, edge, map.getBearing())
  }

  draw()
  map.on('move', draw)
  map.on('resize', draw)
}

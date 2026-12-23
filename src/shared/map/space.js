// What's behind the globe: stars, light on its edge and a ring with the compass directions.
// MapLibre leaves everything outside the globe see-through, so a canvas behind it shows.

const TILE = 512 // px, the size MapLibre's zoom levels count in: at zoom 0 the whole world is this wide
const STARS = 500
const GLOW_SIZE = 1024 // px, how big the picture of the glow is
const GLOW_REACH = 1.3 // and how far it goes: this many times as far as the edge of the globe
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

/*
 * Air catching light around the edge, more of it at the top left, where the glass has its light too.
 * This is drawn once, as a picture of its own, and then only stretched to the size of the globe:
 * working out these colours again for every frame makes the camera's flights stutter.
 */
function makeGlow() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = GLOW_SIZE
  const ctx = canvas.getContext('2d')
  const half = GLOW_SIZE / 2
  const edge = half / GLOW_REACH
  ctx.translate(half, half)
  for (const shift of [0, edge * 0.07]) {
    const glow = ctx.createRadialGradient(-shift, -shift, edge * 0.98, -shift, -shift, edge * 1.18)
    glow.addColorStop(0, 'rgba(111, 194, 201, .34)')
    glow.addColorStop(0.3, 'rgba(111, 194, 201, .12)')
    glow.addColorStop(1, 'rgba(111, 194, 201, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(-half, -half, GLOW_SIZE, GLOW_SIZE)
  }
  // Cut out the middle, so there is no bright disc before the globe itself has loaded
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.arc(0, 0, edge * 0.99, 0, 2 * Math.PI)
  ctx.fill()
  return canvas
}

// The compass: a mark every 2 degrees, a longer one every 10, the longest at the letters.
function paintRing(ctx, edge, bearing) {
  const ring = edge * 1.05 + 8
  ctx.fillStyle = 'rgba(205, 230, 232, .5)'
  ctx.save()
  ctx.rotate(-bearing * DEGREES)
  for (let angle = 0; angle < 360; angle += 2) {
    const length = angle % 90 === 0 ? 12 : angle % 10 === 0 ? 8 : 4
    ctx.fillRect(-0.5, -ring - length, 1, length)
    ctx.rotate(2 * DEGREES)
  }
  ctx.restore()

  ctx.fillStyle = 'rgba(205, 230, 232, .75)'
  ctx.font = '500 11px "Geist Mono", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [index, name] of ['N', 'E', 'S', 'W'].entries()) {
    const angle = (index * 90 - bearing - 90) * DEGREES // canvas angles start at 3 o'clock
    ctx.fillText(name, Math.cos(angle) * (ring + 23), Math.sin(angle) * (ring + 23))
  }
}

/** Keeps `canvas`, which lies behind the map and is as big, in step with the camera. */
export function drawSpace(canvas, map) {
  const ctx = canvas.getContext('2d')
  const stars = makeStars()
  let width, height, glow

  const draw = () => {
    const center = map.getCenter()
    const middle = map.project(center) // not the middle of the screen: the side panel takes some of it
    const edge = edgeRadius({ zoom: map.getZoom(), lat: center.lat, height, fov: map.getVerticalFieldOfView() })
    const corner = Math.hypot(Math.max(middle.x, width - middle.x), Math.max(middle.y, height - middle.y))

    // Zoomed in, the globe fills the screen. There's nothing to draw then, and a hidden canvas is
    // one less thing to put together for every frame. (Without a size, `edge` isn't a number.)
    const isVisible = edge < corner
    if (canvas.hidden === isVisible) canvas.hidden = !isVisible
    if (!isVisible) return

    const scale = window.devicePixelRatio
    const [pixelsWide, pixelsHigh] = [Math.round(width * scale), Math.round(height * scale)]
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh
    // Wipe it clean. ctx.reset() would do that too, but Safari only has it since version 17.2.
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, pixelsWide, pixelsHigh)

    ctx.setTransform(scale, 0, 0, scale, middle.x * scale, middle.y * scale)
    ctx.save()
    ctx.rotate(-map.getBearing() * DEGREES)
    paintStars(ctx, stars, center, 2 * corner)
    ctx.restore()
    // Tilted, the globe's outline is no longer a circle around the middle, so these fade out
    ctx.globalAlpha = Math.max(0, 1 - map.getPitch() / 20)
    glow ??= makeGlow()
    const reach = edge * GLOW_REACH
    ctx.drawImage(glow, -reach, -reach, 2 * reach, 2 * reach)
    paintRing(ctx, edge, map.getBearing())
  }

  // Not on every move: asking for the size makes the browser work out the layout again.
  const measure = () => {
    ({ clientWidth: width, clientHeight: height } = map.getContainer())
    draw()
  }

  measure()
  map.on('move', draw)
  map.on('resize', measure)
}

// The camera's big moves: the landing when the app opens, up to orbit when a page opens over the
// map, and back down when it closes.
import { WIDE, prefersReducedMotion, restingPadding } from './mapContext.js'
import { zoomForEdge } from './space.js'

const OPENING_MS = 4200
const ARRIVAL_MS = 1800 // from here on it's close enough to show the cards
const FLIGHT_MS = 1600

// Up to orbit and back start and end gently. A page takes a moment to appear, and a flight that is
// fast from the start would jump over that moment.
const smooth = (t) => t * t * (3 - 2 * t)

// On narrow screens the globe is only the top of a longer page, so it stays as it is there.
const canLift = () => window.matchMedia(WIDE).matches && !prefersReducedMotion()

// Above the same place, with the globe rising from the bottom of the screen.
function orbitView(map) {
  const height = map.getContainer().clientHeight
  const { lat } = map.getCenter()
  return {
    zoom: zoomForEdge({ edge: height * 0.62, lat, height, fov: map.getVerticalFieldOfView() }),
    pitch: 0,
    padding: { top: height / 2, right: 0, bottom: 0, left: 0 },
  }
}

/**
 * lift() goes up to orbit and land() comes back to where the map was. The first land() is the
 * opening, which goes to `landing`. Both can be called at any moment, also halfway through the
 * other. `onArrive` runs when the opening is close enough, or when the user cuts it short.
 */
export function createOrbit(map, landing, onArrive) {
  let returnTo = landing // where to come down, kept from the lift-off until the landing is over
  let isLanding = false
  let isOpening = true

  const landed = () => {
    returnTo = null
    isLanding = false
    isOpening = false
    onArrive()
  }

  return {
    /** Whether the camera is in orbit, or on its way up or down. */
    isUp: () => returnTo != null,

    lift() {
      if (!canLift()) return
      map.off('moveend', landed) // the landing that this may interrupt isn't over
      isLanding = false
      // Not the centre: it stays the same, unless a followed plane moves it in the meantime.
      returnTo ??= { zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }
      map.easeTo({ ...orbitView(map), duration: FLIGHT_MS, easing: smooth })
    },

    land() {
      if (!returnTo || isLanding) return
      map.stop() // says "moveend" if the lift-off is still going on, so only then listen for ours
      isLanding = true
      map.once('moveend', landed)
      const flight = isOpening ? { duration: OPENING_MS } : { duration: FLIGHT_MS, easing: smooth }
      map.flyTo({ ...returnTo, ...flight, padding: restingPadding(), curve: 1.3 })
      if (isOpening) setTimeout(onArrive, ARRIVAL_MS)
    },
  }
}

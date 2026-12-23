import { useEffect } from 'react'
import { prefersReducedMotion } from '../map/mapContext'

// Everything that uses the glass recipe in App.css
const GLASS = '.glass, .card, .layer-toggle, .segments, .feed-pill, .feed-warning, .globe-label, .hud-chip, .ghost-button'
const REACH = 260 // px; the same as the size of the light in App.css

/** From the mouse to the nearest point of a box: 0 when it's inside. */
function distance(mouse, box) {
  const dx = Math.max(box.left - mouse.x, 0, mouse.x - box.right)
  const dy = Math.max(box.top - mouse.y, 0, mouse.y - box.bottom)
  return Math.hypot(dx, dy)
}

/**
 * The edges of the glass catch light near the mouse. This only tells each piece of glass where
 * the mouse is, measured from its own top left corner. The rim in App.css draws the light there.
 */
export default function useCursorLight() {
  useEffect(() => {
    if (prefersReducedMotion()) return
    let mouse = null // where it is now, or null when it has left the window
    let lit = []
    let frame = null

    function update() {
      frame = null
      // All the measuring first, then all the changes, so the browser works out the layout once.
      const near = []
      if (mouse) {
        for (const glass of document.querySelectorAll(GLASS)) {
          const box = glass.getBoundingClientRect()
          if (distance(mouse, box) < REACH) near.push({ glass, x: mouse.x - box.left, y: mouse.y - box.top })
        }
      }
      for (const glass of lit) {
        glass.style.removeProperty('--light-x')
        glass.style.removeProperty('--light-y')
      }
      for (const { glass, x, y } of near) {
        glass.style.setProperty('--light-x', `${x}px`)
        glass.style.setProperty('--light-y', `${y}px`)
      }
      lit = near.map(({ glass }) => glass)
    }

    // The mouse can report hundreds of moves a second. Only the last one before each frame counts.
    const moveTo = (point) => {
      mouse = point
      frame ??= requestAnimationFrame(update)
    }
    const onMove = (event) => {
      if (event.pointerType === 'mouse') moveTo({ x: event.clientX, y: event.clientY })
    }
    const onLeave = () => moveTo(null)

    window.addEventListener('pointermove', onMove)
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [])
}

import { useId, useRef } from 'react'
import './ui.css'

const GAP = 8

/**
 * A button that opens a small panel under it. The browser's popover does the rest: it closes on
 * Escape or a click elsewhere, and it's always on top, even of the side panel.
 * `label` is what screen readers say; `button` is what the button shows.
 */
export default function Menu({ label, button, className = '', children }) {
  const id = useId()
  const panel = useRef(null)

  // Lines the panel up with the right edge of the button (ui.css uses these two).
  const place = (event) => {
    const { bottom, right } = event.currentTarget.getBoundingClientRect()
    panel.current.style.setProperty('--menu-top', `${bottom + GAP}px`)
    panel.current.style.setProperty('--menu-right', `${Math.max(12, document.documentElement.clientWidth - right)}px`)
  }

  // Choosing something closes the menu. Add data-stay-open to a button that shouldn't.
  const closeAfterChoice = (event) => {
    const chosen = event.target.closest('a, button')
    if (chosen && !('stayOpen' in chosen.dataset)) panel.current.hidePopover()
  }

  return (
    <>
      <button type="button" className={`ghost-button ${className}`} popoverTarget={id} aria-label={label} onClick={place}>
        {button}
      </button>
      <div ref={panel} id={id} popover="auto" className="menu glass" onClick={closeAfterChoice}>
        <div className="menu-content">{children}</div>
      </div>
    </>
  )
}

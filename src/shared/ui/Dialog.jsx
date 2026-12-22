import { useEffect, useId, useRef, useState } from 'react'
import './ui.css'

/**
 * A pop-up with a title. Show it by rendering it, and stop rendering it to close it.
 * `onClose` runs when the user closes it with the button or Escape.
 */
export default function Dialog({ title, closeLabel = 'Close', onClose, children }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [opener] = useState(() => document.activeElement) // the button that opened it

  // showModal() dims the page, keeps the keyboard inside the pop-up and closes on Escape.
  useEffect(() => {
    dialog.current.showModal()
    dialog.current.querySelector('input, select, textarea')?.focus() // instead of the Close button
    return () => opener?.focus()
  }, [opener])

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} aria-labelledby={titleId}>
      <div className="card">
        <div className="dialog-content">
          <header className="dialog-header">
            <h2 id={titleId} className="details-title">{title}</h2>
            <button type="button" className="link-button" onClick={() => dialog.current.close()}>{closeLabel}</button>
          </header>
          {children}
        </div>
      </div>
    </dialog>
  )
}

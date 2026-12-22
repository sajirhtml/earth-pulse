import { useEffect, useRef, useState } from 'react'
import { go } from './path'
import './page.css'

/** A full page over the globe, which keeps running behind it. */
export default function Page({ title, children }) {
  const heading = useRef(null)
  const [opener] = useState(() => document.activeElement) // the button that opened it

  useEffect(() => {
    const mapTitle = document.title
    document.title = `${title} | Earth Pulse`
    return () => { document.title = mapTitle }
  }, [title])

  // The keyboard and screen readers continue from here instead of from the map underneath,
  // and go back to where they were afterwards.
  useEffect(() => {
    heading.current.focus()
    return () => {
      if (document.activeElement === document.body) opener?.focus()
    }
  }, [opener])

  return (
    <div className="page">
      <div className="page-scroll">
        <div className="page-content">
          <header className="page-header">
            <h2 ref={heading} tabIndex={-1}>{title}</h2>
            <button type="button" className="ghost-button" onClick={() => go('/')}>Close</button>
          </header>
          {children}
        </div>
      </div>
    </div>
  )
}

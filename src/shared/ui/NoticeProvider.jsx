import { useCallback, useEffect, useState } from 'react'
import { NoticeContext } from './noticeContext'
import './ui.css'

const SHOWN_MS = 6000

/** Shows the messages sent with useNotice(), one at a time. */
export default function NoticeProvider({ children }) {
  const [message, setMessage] = useState(null) // { text, stay }
  const notice = useCallback((text, { stay = false } = {}) => setMessage({ text, stay }), [])

  useEffect(() => {
    if (!message || message.stay) return
    const timer = setTimeout(() => setMessage(null), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <NoticeContext.Provider value={notice}>
      {children}
      {/* Always on the page, because screen readers only announce changes inside it. */}
      <div className="notice-area" role="status">
        {message && (
          <div className="notice glass">
            <p>{message.text}</p>
            <button type="button" className="icon-button" aria-label="Dismiss" onClick={() => setMessage(null)}>✕</button>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  )
}

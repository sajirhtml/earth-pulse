import { useCallback, useEffect, useRef, useState } from 'react'
import { useLive } from './liveContext'

const REFRESH_MS = 30000 // in case a message on the live channel gets lost

/**
 * Loads something from our server and keeps it up to date while the component is on screen:
 *   const load = useCallback(() => fetchReports(page), [page])
 *   const { data, at, error, reload } = useLiveData(load, 'reports')
 *
 * It loads again when `load` changes, when the server says that `event` happened, and every
 * 30 seconds. `data` is null until the first answer. After a failed request the old data stays
 * and `error` says why. `at` is when the data came in.
 */
export default function useLiveData(load, event) {
  const [state, setState] = useState({ data: null, at: 0, error: '' })
  const lastRequest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++lastRequest.current
    let news
    try {
      news = { data: await load(), at: Date.now(), error: '' }
    } catch (problem) {
      news = { error: problem.message }
    }
    // Answers can overtake each other. Only the one to the latest question counts.
    if (request === lastRequest.current) setState((previous) => ({ ...previous, ...news }))
  }, [load])

  useEffect(() => {
    reload()
    const timer = setInterval(reload, REFRESH_MS)
    return () => clearInterval(timer)
  }, [reload])
  useLive(event, reload)

  return { ...state, reload }
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { onUnauthorized } from '../api'
import { useNotice } from '../ui/noticeContext'
import AuthForm from './AuthForm'
import NewPasswordDialog from './NewPasswordDialog'
import * as api from './authApi'
import { AuthContext } from './authContext'
import { afterAnswer, sessionFor, UNKNOWN } from './session'

const RETRY_MS = 3000

/** Remembers who is logged in and shares it with the whole app (useAuth in authContext.js). */
export default function AuthProvider({ children }) {
  const notice = useNotice()
  const [session, setSession] = useState(UNKNOWN)
  const [formOpen, setFormOpen] = useState(false)
  // The same session, for code that runs later, and the turn that session.js explains.
  const latest = useRef({ session: UNKNOWN, turn: 0 })
  const otherTabs = useRef(null)

  const update = useCallback((next) => {
    latest.current.session = next
    setSession(next)
  }, [])

  // Asks the server who we are. Returns false if it didn't answer.
  const refresh = useCallback(async () => {
    const asked = latest.current.turn
    const answer = await api.fetchMe()
    const { session: before, turn } = latest.current
    const after = afterAnswer(before, answer, { asked, turn })
    update(after)
    const ended = (before.user || before.pending) && !after.user && !after.pending
    if (ended) notice(`You were logged out. ${answer.reason}`, { stay: true })
    return !answer.unknown
  }, [notice, update])

  // On page load, ask whether the cookie still logs us in, until the server answers.
  useEffect(() => {
    let active = true
    let timer = null
    async function ask() {
      const answered = await refresh()
      if (active && !answered) timer = setTimeout(ask, RETRY_MS)
    }
    ask()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [refresh])

  // Another request was refused because our login ended: find out why, and show it.
  useEffect(() => onUnauthorized(refresh), [refresh])

  // This browser's other tabs share the cookie, so tell them when it changes.
  useEffect(() => {
    const channel = new BroadcastChannel('earth-pulse-login')
    channel.onmessage = () => refresh()
    otherTabs.current = channel
    return () => channel.close()
  }, [refresh])

  /**
   * Runs `request`, which logs in, logs out or changes the account, and returns the account
   * as it is now (null when logged out).
   */
  const changeLogin = useCallback(async (request) => {
    latest.current.turn += 1 // "who are we?" asked before this is out of date
    const account = await request()
    latest.current.turn += 1 // and so is anything asked while it ran
    update(sessionFor(account))
    otherTabs.current?.postMessage('changed')
  }, [update])

  const value = useMemo(
    () => ({
      ...session,
      refresh,
      changeLogin,
      openLogin: () => setFormOpen(true),
      login: (fields) => changeLogin(() => api.login(fields)),
      signup: (fields) => changeLogin(() => api.signup(fields)),
      logout: () => changeLogin(api.logout),
    }),
    [session, refresh, changeLogin],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      {formOpen && <AuthForm onClose={() => setFormOpen(false)} />}
      {session.pending && <NewPasswordDialog />}
    </AuthContext.Provider>
  )
}

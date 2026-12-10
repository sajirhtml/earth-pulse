import { useEffect, useMemo, useState } from 'react'
import * as api from './authApi'
import { AuthContext } from './authContext'

// Remembers who is logged in and shares it with the whole app.
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)

  // On page load, ask the server whether the cookie still logs us in.
  useEffect(() => {
    api.fetchMe().then((found) => {
      if (found) setUser(found)
    })
  }, [])

  const value = useMemo(
    () => ({
      user,
      signup: async (fields) => setUser(await api.signup(fields)),
      login: async (fields) => setUser(await api.login(fields)),
      logout: async () => {
        await api.logout()
        setUser(null)
      },
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

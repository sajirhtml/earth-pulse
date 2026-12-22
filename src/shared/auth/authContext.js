import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

/**
 * Who is logged in, and how to change that. Works in any component:
 *   const { user } = useAuth()     // { id, name, email, role }, or null when logged out
 *
 * Also returns:
 *   ready               false until the server has told us whether someone is logged in
 *   openLogin()         opens the log in form
 *   login, signup, logout
 *   changeLogin(request)  for anything else that changes the account; see AuthProvider.jsx
 *   refresh()           asks the server again who we are
 */
export const useAuth = () => useContext(AuthContext)

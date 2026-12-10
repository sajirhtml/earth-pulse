import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

// Who is logged in, from any component:
//   const { user } = useAuth()     // null when logged out, else { id, name, email, role }
// It also gives signup(fields), login(fields) and logout().
export const useAuth = () => useContext(AuthContext)

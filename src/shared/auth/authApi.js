// Requests to the log in URLs (server/src/shared/authRoutes.js).
import { call } from '../api.js'

export const signup = async (fields) => (await call('POST', '/api/auth/signup', fields)).user
export const login = async (fields) => (await call('POST', '/api/auth/login', fields)).user
export const logout = () => call('POST', '/api/auth/logout')

/**
 * Who does the login cookie say we are? Returns { account }, { loggedOut, reason }, or
 * { unknown } if the server didn't answer.
 */
export async function fetchMe() {
  try {
    return { account: (await call('GET', '/api/auth/me')).user }
  } catch (error) {
    return error.status === 401 ? { loggedOut: true, reason: error.message } : { unknown: true }
  }
}

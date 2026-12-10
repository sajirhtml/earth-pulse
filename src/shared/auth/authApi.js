// Talks to the server's login URLs (server/src/shared/authRoutes.js).

const UNREACHABLE = 'Could not reach the server. Try again.'

async function call(path, options) {
  let response
  try {
    response = await fetch(`/api/auth/${path}`, options)
  } catch {
    throw new Error(UNREACHABLE) // no connection at all
  }
  const body = await response.json().catch(() => null) // log out sends back nothing
  if (!response.ok) throw new Error(body?.error ?? UNREACHABLE)
  return body
}

const send = (path, fields = {}) =>
  call(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(fields),
  })

// The logged-in user, or null.
export const fetchMe = () => call('me').then((body) => body.user).catch(() => null)
export const signup = (fields) => send('signup', fields).then((body) => body.user)
export const login = (fields) => send('login', fields).then((body) => body.user)
export const logout = () => send('logout')

// A request to our own server that answers with JSON. The login cookie is sent automatically.

const UNREACHABLE = 'Could not reach the server. Try again.'

const listeners = new Set()

/** Calls `listener` when an answer says our login has ended. Returns a function that stops it. */
export function onUnauthorized(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Returns the answer, or null if it's empty. If it didn't work, throws an Error with a message
 * to show, and `status`: the HTTP number, or 0 if our server never answered.
 */
export async function call(method, url, body) {
  const response = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null)
  if (response?.status === 204) return null

  // Our server always answers with JSON. Anything else is an error page from something in between.
  const data = await response?.json().catch(() => null)
  if (response?.ok && data) return data

  // The log in addresses answer 401 for a wrong password, which says nothing about our login.
  if (response?.status === 401 && !url.startsWith('/api/auth/')) listeners.forEach((listener) => listener())
  const error = new Error(data?.error ?? UNREACHABLE)
  error.status = data?.error ? response.status : 0
  throw error
}

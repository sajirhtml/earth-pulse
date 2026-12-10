// Requests to /api/air/watchlist. The login cookie is sent automatically.

async function call(method, path = '', body) {
  const response = await fetch(`/api/air/watchlist${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new Error('Cannot reach the server')
  })
  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Cannot reach the server')
  return data
}

export const fetchEntries = async () => (await call('GET')).entries
export const createEntry = async (fields) => (await call('POST', '', fields)).entry
export const saveEntry = async (id, fields) => (await call('PUT', `/${id}`, fields)).entry
export const removeEntry = (id) => call('DELETE', `/${id}`)
export const fetchHistory = async (id) => (await call('GET', `/${id}/history`)).points

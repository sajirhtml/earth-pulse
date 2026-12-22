// Requests to /api/air/watchlist.
import { call } from '../../shared/api'

const URL = '/api/air/watchlist'

export const fetchEntries = async () => (await call('GET', URL)).entries
export const createEntry = async (fields) => (await call('POST', URL, fields)).entry
export const saveEntry = async (id, fields) => (await call('PUT', `${URL}/${id}`, fields)).entry
export const removeEntry = (id) => call('DELETE', `${URL}/${id}`)
export const fetchHistory = async (id) => (await call('GET', `${URL}/${id}/history`)).points

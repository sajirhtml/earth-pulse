// Requests to /api/air/searches: the recent searches of the logged-in user.
import { call } from '../../shared/api'

const URL = '/api/air/searches'

export const fetchSearches = async () => (await call('GET', URL)).searches
export const saveSearch = async ({ icao24, callsign, registration }) =>
  (await call('POST', URL, { icao24, callsign, registration })).search
export const clearSearches = () => call('DELETE', URL)

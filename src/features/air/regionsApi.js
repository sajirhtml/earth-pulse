// Requests to /api/air/regions: the areas whose traffic is counted.
import { call } from '../../shared/api'

const URL = '/api/air/regions'

export const fetchRegions = async () => (await call('GET', URL)).regions
export const createRegion = async (fields) => (await call('POST', URL, fields)).region
export const removeRegion = (id) => call('DELETE', `${URL}/${id}`)
export const fetchTraffic = async (id) => (await call('GET', `${URL}/${id}/traffic`)).samples

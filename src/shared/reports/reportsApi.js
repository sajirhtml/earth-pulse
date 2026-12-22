// Your own problem reports (server/src/shared/reportsRoutes.js). The admins' side is in admin/adminApi.js.
import { call } from '../api'

const URL = '/api/reports'

export const fetchMyReports = async () => (await call('GET', URL)).reports
export const sendReport = (fields) => call('POST', URL, fields)

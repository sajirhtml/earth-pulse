// Requests to /api/admin (server/src/shared/adminRoutes.js). Only admins get an answer.
import { call } from '../api.js'

const URL = '/api/admin'

export const fetchStats = () => call('GET', `${URL}/stats`)

// query: { q, show, page }. Returns { users, total, page, pages }.
export const fetchUsers = (query) => call('GET', `${URL}/users?${new URLSearchParams(query)}`)
export const updateUser = (id, change) => call('PATCH', `${URL}/users/${id}`, change)
export const deleteUser = (id) => call('DELETE', `${URL}/users/${id}`)
export const giveTemporaryPassword = (id) => call('POST', `${URL}/users/${id}/temporary-password`)

// query: { show, page }. Returns { reports, total, page, pages }.
export const fetchReports = (query) => call('GET', `${URL}/reports?${new URLSearchParams(query)}`)
export const closeReport = (id, answer) => call('POST', `${URL}/reports/${id}/close`, { answer })

export const fetchAnnouncements = async () => (await call('GET', `${URL}/announcements`)).announcements
export const sendAnnouncement = (fields) => call('POST', `${URL}/announcements`, fields)
export const deleteAnnouncement = (id) => call('DELETE', `${URL}/announcements/${id}`)

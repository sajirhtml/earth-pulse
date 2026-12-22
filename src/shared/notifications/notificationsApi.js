// Requests to /api/notifications (server/src/shared/notificationsRoutes.js).
import { call } from '../api'

const URL = '/api/notifications'

export const fetchNotifications = async () => (await call('GET', URL)).notifications
export const markNotificationsRead = (ids) => call('POST', `${URL}/read`, { ids })

// Requests to /api/air/notifications.
import { call } from '../../shared/api'

const URL = '/api/air/notifications'

export const fetchNotifications = async () => (await call('GET', URL)).notifications
export const markNotificationsRead = (ids) => call('POST', `${URL}/read`, { ids })

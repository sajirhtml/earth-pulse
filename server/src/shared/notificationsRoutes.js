// These URLs start with /api/notifications (see app.js).
import { Router } from 'express'
import { listNotifications, markNotificationsRead } from './notificationsController.js'
import { requireLogin } from './requireLogin.js'

const router = Router()

router.get('/', requireLogin, listNotifications)
router.post('/read', requireLogin, markNotificationsRead)

export default router

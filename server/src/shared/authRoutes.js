// Which URL runs which function. These all start with /api/auth.
import { Router } from 'express'
import { login, logout, me, signup } from './authController.js'
import { identify } from './requireLogin.js'

const router = Router()

router.post('/signup', signup)
router.post('/login', login)
router.post('/logout', logout)
router.get('/me', identify, me)

export default router

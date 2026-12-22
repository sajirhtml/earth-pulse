// Your own account. These all start with /api/account.
import { Router } from 'express'
import { changePassword, deleteAccount, logoutOthers, updateProfile } from './accountController.js'
import { identify, requireLogin } from './requireLogin.js'

const router = Router()

router.put('/', requireLogin, updateProfile)
router.put('/password', identify, changePassword) // the one thing a temporary password allows
router.post('/logout-others', requireLogin, logoutOthers)
router.post('/delete', requireLogin, deleteAccount)

export default router

// Land module (Member 3). These URLs start with /api/land.
import { Router } from 'express'
import { requireLogin } from '../../shared/requireLogin.js'
import { getAddress } from './controller.js'
import {
  createIncident,
  deleteIncident,
  listIncidentHistory,
  listIncidents,
  listTraffic,
} from './trafficController.js'

const router = Router()

router.get('/address', getAddress)
router.get('/traffic', listTraffic)
router.get('/incidents', listIncidents)
router.get('/incidents/history', listIncidentHistory)
router.post('/incidents', requireLogin, createIncident)
router.delete('/incidents/:id', requireLogin, deleteIncident)

export default router

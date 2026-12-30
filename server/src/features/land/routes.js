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
import { listPlaces, createPlace, deletePlace } from './placesController.js'
import { planRoute } from './routeController.js'
import { listTrips, createTrip, deleteTrip } from './tripsController.js'
import {
  listShares,
  createShare,
  deleteShare,
  updateShareLocation,
  getSharedLocation,
} from './sharesController.js'

const router = Router()

router.get('/address', getAddress)
router.get('/traffic', listTraffic)
router.get('/incidents', listIncidents)
router.get('/incidents/history', listIncidentHistory)
router.post('/incidents', requireLogin, createIncident)
router.delete('/incidents/:id', requireLogin, deleteIncident)
router.get('/places', requireLogin, listPlaces)
router.post('/places', requireLogin, createPlace)
router.delete('/places/:id', requireLogin, deletePlace)
router.get('/route', requireLogin, planRoute)
router.get('/trips', requireLogin, listTrips)
router.post('/trips', requireLogin, createTrip)
router.delete('/trips/:id', requireLogin, deleteTrip)
router.get('/shares', requireLogin, listShares)
router.post('/shares', requireLogin, createShare)
router.delete('/shares/:id', requireLogin, deleteShare)
router.put('/shares/location', requireLogin, updateShareLocation)
router.get('/shared/:token', getSharedLocation)

export default router

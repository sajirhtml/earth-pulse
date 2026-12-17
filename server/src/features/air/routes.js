// Air module (Member 1). These URLs start with /api/air.
import { Router } from 'express'
import { requireLogin } from '../../shared/requireLogin.js'
import { getAircraft, getOneAircraft, getSnapshot, searchAircraft } from './controller.js'
import { listNotifications, markNotificationsRead } from './notificationsController.js'
import { addSearch, clearSearches, deleteSearch, listSearches } from './searchesController.js'
import { addRegion, deleteRegion, listRegions, regionTraffic } from './regionsController.js'
import {
  addToWatchlist,
  deleteWatchlistEntry,
  listWatchlist,
  updateWatchlistEntry,
  watchlistHistory,
  watchlistLive,
} from './watchlistController.js'

const router = Router()

router.get('/aircraft', getAircraft)
router.get('/aircraft/:hex', getOneAircraft)
router.get('/snapshot', getSnapshot)
router.get('/search', searchAircraft)

router.get('/searches', requireLogin, listSearches)
router.post('/searches', requireLogin, addSearch)
router.delete('/searches', requireLogin, clearSearches)
router.delete('/searches/:id', requireLogin, deleteSearch)

router.get('/watchlist', requireLogin, listWatchlist)
router.post('/watchlist', requireLogin, addToWatchlist)
router.get('/watchlist/live', requireLogin, watchlistLive)
router.get('/watchlist/:id/history', requireLogin, watchlistHistory)
router.put('/watchlist/:id', requireLogin, updateWatchlistEntry)
router.delete('/watchlist/:id', requireLogin, deleteWatchlistEntry)

router.get('/notifications', requireLogin, listNotifications)
router.post('/notifications/read', requireLogin, markNotificationsRead)

router.get('/regions', requireLogin, listRegions)
router.post('/regions', requireLogin, addRegion)
router.delete('/regions/:id', requireLogin, deleteRegion)
router.get('/regions/:id/traffic', requireLogin, regionTraffic)

export default router

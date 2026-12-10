// Air module (Member 1). These URLs start with /api/air.
import { Router } from 'express'
import { requireLogin } from '../../shared/requireLogin.js'
import { getAircraft, getOneAircraft, searchAircraft } from './controller.js'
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
router.get('/search', searchAircraft)

router.get('/watchlist', requireLogin, listWatchlist)
router.post('/watchlist', requireLogin, addToWatchlist)
router.get('/watchlist/live', requireLogin, watchlistLive)
router.get('/watchlist/:id/history', requireLogin, watchlistHistory)
router.put('/watchlist/:id', requireLogin, updateWatchlistEntry)
router.delete('/watchlist/:id', requireLogin, deleteWatchlistEntry)

export default router

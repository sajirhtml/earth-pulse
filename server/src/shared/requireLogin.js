// Put this in front of any route that needs a logged-in user:
//   router.get('/watchlist', requireLogin, listWatchlist)
// Inside the function, req.user is { id, name, email, role }.
import { accountFromToken } from './session.js'

// Works out who is asking. On its own it also lets in someone who still has to replace a
// temporary password, so only the routes they need for that use it. The rest use requireLogin.
export async function identify(req, res, next) {
  const { user, error } = await accountFromToken(req.cookies.token)
  if (error) return res.status(401).json({ error })
  req.user = user
  next()
}

export const requireLogin = (req, res, next) =>
  identify(req, res, () => {
    if (req.user.mustChangePassword) return res.status(403).json({ error: 'Choose a new password first' })
    next()
  })

// Goes after requireLogin:  router.get('/users', requireLogin, requireAdmin, listUsers)
export function requireAdmin(req, res, next) {
  if (req.user.role !== 'ADMIN') return res.status(403).json({ error: 'Admins only' })
  next()
}

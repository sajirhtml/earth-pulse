// Put this in front of any route that needs a logged-in user:
//   router.get('/watchlist', requireLogin, listWatchlist)
// Inside the function, req.user is { id, name, email, role }.
import jwt from 'jsonwebtoken'
import { prisma } from '../db.js'

const refuse = (res) => res.status(401).json({ error: 'Please log in' })

export async function requireLogin(req, res, next) {
  let userId
  try {
    // Throws if the cookie is missing, changed by hand or expired.
    userId = jwt.verify(req.cookies.token, process.env.JWT_SECRET).userId
  } catch {
    return refuse(res)
  }

  // Read the user each time, so a deleted account or a changed role takes effect at once.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true },
  })
  if (!user) return refuse(res)

  req.user = user
  next()
}

// Goes after requireLogin:  router.get('/users', requireLogin, requireAdmin, listUsers)
export function requireAdmin(req, res, next) {
  if (req.user.role !== 'ADMIN') return res.status(403).json({ error: 'Admins only' })
  next()
}

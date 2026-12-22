// Who is logged in. A login is a signed token in a cookie: this file makes one and checks one.
import jwt from 'jsonwebtoken'
import { prisma } from '../db.js'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export const SUSPENDED = 'This account is suspended. Ask an admin for help.'

// The login cookie. The same settings are used to set it and to clear it.
export const cookieOptions = {
  httpOnly: true, // scripts on the page can't read it
  sameSite: 'lax', // other websites can't send requests with it
  secure: process.env.NODE_ENV === 'production', // HTTPS only when deployed
  path: '/',
}

/**
 * What the browser and the routes may know about an account: never the password hash.
 * A new field for everyone to see only has to be added here.
 */
export function publicUser({ id, name, email, role, temporaryPasswordUntil }) {
  const user = { id, name, email, role }
  if (temporaryPasswordUntil) user.mustChangePassword = true
  return user
}

/** Logs this browser in as `user`, a row from the database. */
export function startSession(res, user) {
  const token = jwt.sign({ userId: user.id, version: user.sessionVersion }, process.env.JWT_SECRET, { expiresIn: '7d' })
  res.cookie('token', token, { ...cookieOptions, maxAge: WEEK_MS })
}

/**
 * Whose token is this? Returns { user }, or { error } with what to tell them.
 * Reads the account each time, so a suspension or a changed role takes effect at once.
 */
export async function accountFromToken(token) {
  let claims
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET) // throws if missing, changed by hand or expired
  } catch {
    return { error: 'Please log in' }
  }

  const user = await prisma.user.findUnique({ where: { id: claims.userId } })
  if (!user) return { error: 'Please log in' } // the account was deleted
  if (user.suspendedAt) return { error: SUSPENDED }
  // Logins from before versions existed have none, which counts as 0.
  if (user.sessionVersion !== (claims.version ?? 0)) return { error: 'Log in again to continue' }
  return { user: publicUser(user) }
}

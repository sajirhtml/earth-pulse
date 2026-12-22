// Checks someone's password, and stops people from guessing it.
import bcrypt from 'bcryptjs'
import { createLimiter } from './limiter.js'

const WINDOW_MS = 15 * 60 * 1000
// The first limit stops someone guessing from one place. The second stops guesses spread
// over many places.
const fromOneAddress = createLimiter({ max: 5, windowMs: WINDOW_MS })
const fromAnywhere = createLimiter({ max: 50, windowMs: WINDOW_MS })

// Compared with when an email has no account. Answering at once would give that away.
const NOBODYS_PASSWORD = bcrypt.hash('nobody has this', 10)

/**
 * Is this the password of `user`, a row from the database, or null if `email` has no account?
 * Returns { right: true or false }, or { wait: seconds } after too many tries.
 */
export async function checkPassword(req, user, email, password) {
  // Counted by account, not by what was typed. To the database "ána@x.com" is ana@x.com, so
  // every spelling would get its own tries. The hash is there so that a new password starts
  // with new tries: someone who guessed wrong too often can use a temporary one right away.
  const account = user ? `account ${user.id} ${user.password}` : `email ${email}`
  const here = `${account} from ${req.ip}`

  // Counted before the check, so guesses sent at the same moment can't slip through. A try
  // the first limit refuses isn't counted by the second, or one browser could use up all 50
  // and lock the owner out everywhere.
  const wait = fromOneAddress.take(here) || fromAnywhere.take(account)
  if (wait) return { wait }

  const right = await bcrypt.compare(password, user ? user.password : await NOBODYS_PASSWORD)
  if (!user || !right) return { right: false }
  fromOneAddress.forget(here)
  return { right: true }
}

export function tooManyTries(res, seconds) {
  const minutes = Math.ceil(seconds / 60)
  res.set('Retry-After', String(seconds))
  res.status(429).json({ error: `Too many tries. Wait ${minutes} minute${minutes === 1 ? '' : 's'}, then try again.` })
}

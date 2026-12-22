// Your own account: name, email, password, other devices, and deleting it.
import bcrypt from 'bcryptjs'
import { prisma } from '../db.js'
import { withAdminLock } from './adminLock.js'
import { isText } from './input.js'
import { recheckUser } from './live.js'
import { checkPassword, tooManyTries } from './passwordCheck.js'
import { cookieOptions, publicUser, startSession } from './session.js'
import { cleanEmail, emailProblem, nameProblem, passwordProblem } from './validation.js'

const findMe = (req) => prisma.user.findUnique({ where: { id: req.user.id } })

// True if `password` is the user's current one. If not, it has already sent the answer.
// That answer is 403 and not 401, because the app takes 401 to mean "your login has ended".
async function confirmPassword(req, res, user, password) {
  if (!isText(password) || !password) {
    res.status(403).json({ error: 'Enter your current password' })
    return false
  }
  const { right, wait } = await checkPassword(req, user, user.email, password)
  if (wait) tooManyTries(res, wait)
  else if (!right) res.status(403).json({ error: 'That is not your current password' })
  return right === true
}

// PUT /api/account  { name, email, currentPassword (only to change the email) }
export async function updateProfile(req, res) {
  const { name, email, currentPassword } = req.body ?? {}
  const problem = nameProblem(name) ?? emailProblem(email)
  if (problem) return res.status(400).json({ error: problem })

  const user = await findMe(req)
  const newEmail = cleanEmail(email)
  // You log in with the email, so someone at your unlocked laptop can't move the account to theirs.
  if (newEmail !== user.email && !(await confirmPassword(req, res, user, currentPassword))) return

  try {
    // Fields are listed one by one, so nobody can send "role": "ADMIN" and get it.
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { name: name.trim(), email: newEmail },
    })
    res.json({ user: publicUser(updated) })
  } catch (error) {
    // P2002 is Prisma's "this unique value already exists"
    if (error.code === 'P2002') return res.status(409).json({ error: 'That email already has an account' })
    throw error
  }
}

// PUT /api/account/password  { currentPassword, newPassword }
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body ?? {}
  const problem = passwordProblem(newPassword)
  if (problem) return res.status(400).json({ error: problem })

  const user = await findMe(req)
  // Someone with a temporary password typed it to log in a moment ago, so it isn't asked again.
  if (!req.user.mustChangePassword && !(await confirmPassword(req, res, user, currentPassword))) return
  if (await bcrypt.compare(newPassword, user.password)) {
    return res.status(400).json({ error: 'Choose a password you are not already using' })
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(newPassword, 10),
      temporaryPasswordUntil: null,
      sessionVersion: { increment: 1 }, // ends every login this account has
    },
  })
  startSession(res, updated) // and starts a new one for this browser
  recheckUser(user.id) // the other browsers find out straight away
  res.json({ user: publicUser(updated) })
}

// POST /api/account/logout-others
export async function logoutOthers(req, res) {
  const updated = await prisma.user.update({
    where: { id: req.user.id },
    data: { sessionVersion: { increment: 1 } },
  })
  startSession(res, updated)
  recheckUser(updated.id)
  res.sendStatus(204)
}

// POST /api/account/delete  { password }
export async function deleteAccount(req, res) {
  const user = await findMe(req)
  if (!(await confirmPassword(req, res, user, req.body?.password))) return

  const deleted = await withAdminLock(user.id, user.id, async (tx, { target, adminCount }) => {
    if (target?.role === 'ADMIN' && adminCount === 1) return false
    await tx.user.deleteMany({ where: { id: user.id } }) // their saved things go with them
    return true
  })
  if (!deleted) {
    return res.status(409).json({ error: 'You are the only admin. Make someone else an admin first.' })
  }
  recheckUser(user.id)
  res.clearCookie('token', cookieOptions)
  res.sendStatus(204)
}

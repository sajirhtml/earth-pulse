// What happens on sign up, log in and log out.
import bcrypt from 'bcryptjs'
import { prisma } from '../db.js'
import { isText } from './input.js'
import { checkPassword, tooManyTries } from './passwordCheck.js'
import { cookieOptions, publicUser, startSession, SUSPENDED } from './session.js'
import { cleanEmail, emailProblem, MAX_EMAIL, nameProblem, passwordProblem } from './validation.js'

export async function signup(req, res) {
  const { name, email, password } = req.body ?? {}
  const problem = nameProblem(name) ?? emailProblem(email) ?? passwordProblem(password)
  if (problem) return res.status(400).json({ error: problem })

  try {
    // Fields are listed one by one, so nobody can send "role": "ADMIN" and get it.
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: cleanEmail(email),
        password: await bcrypt.hash(password, 10),
        lastLoginAt: new Date(),
      },
    })
    startSession(res, user)
    res.status(201).json({ user: publicUser(user) })
  } catch (error) {
    // P2002 is Prisma's "this unique value already exists"
    if (error.code === 'P2002') return res.status(409).json({ error: 'That email already has an account' })
    throw error
  }
}

export async function login(req, res) {
  const { email, password } = req.body ?? {}
  if (!isText(email) || !isText(password) || email.length > MAX_EMAIL) {
    return res.status(400).json({ error: 'Enter your email and password' })
  }

  const address = cleanEmail(email)
  const user = await prisma.user.findUnique({ where: { email: address } })
  const { right, wait } = await checkPassword(req, user, address, password)
  if (wait) return tooManyTries(res, wait)
  // Same message for both mistakes, so nobody can find out which emails have accounts.
  if (!right) return res.status(401).json({ error: 'Wrong email or password' })

  // Only told to someone who knows the password.
  if (user.suspendedAt) return res.status(403).json({ error: SUSPENDED })
  if (user.temporaryPasswordUntil && user.temporaryPasswordUntil < new Date()) {
    return res.status(403).json({ error: 'This temporary password has expired. Ask an admin for a new one.' })
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  // Uses the account as it was when the password was checked. If the password was changed
  // since, this login belongs to the old one and is already over.
  startSession(res, user)
  res.json({ user: publicUser(user) })
}

export function logout(req, res) {
  res.clearCookie('token', cookieOptions)
  res.sendStatus(204)
}

// `identify` has already put the user on the request.
export function me(req, res) {
  res.json({ user: req.user })
}

// What happens on sign up, log in and log out.
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../db.js'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

// The login cookie. The same settings are used to set it and to clear it.
const cookieOptions = {
  httpOnly: true, // scripts on the page can't read it
  sameSite: 'lax', // other websites can't send requests with it
  secure: process.env.NODE_ENV === 'production', // HTTPS only when deployed
  path: '/',
}

// Never send the password hash back to the browser.
const publicUser = ({ id, name, email, role }) => ({ id, name, email, role })

// "  Ana@X.com " and "ana@x.com" are the same account.
const cleanEmail = (email) => email.trim().toLowerCase()

const isText = (value) => typeof value === 'string'

// Puts a signed token with the user's id in a cookie. This is what "logged in" means.
function startSession(res, user) {
  const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' })
  res.cookie('token', token, { ...cookieOptions, maxAge: WEEK_MS })
}

export async function signup(req, res) {
  const { name, email, password } = req.body ?? {}

  if (!isText(name) || !name.trim() || name.length > 100) {
    return res.status(400).json({ error: 'Enter your name (up to 100 characters)' })
  }
  if (!isText(email) || !email.includes('@') || email.length > 190) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  if (!isText(password) || password.length < 8) {
    return res.status(400).json({ error: 'Use a password of at least 8 characters' })
  }

  try {
    // Fields are listed one by one, so nobody can send "role": "ADMIN" and get it.
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: cleanEmail(email),
        password: await bcrypt.hash(password, 10),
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
  if (!isText(email) || !isText(password)) {
    return res.status(400).json({ error: 'Enter your email and password' })
  }

  const user = await prisma.user.findUnique({ where: { email: cleanEmail(email) } })
  // Same message for both mistakes, so nobody can find out which emails have accounts.
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Wrong email or password' })
  }

  startSession(res, user)
  res.json({ user: publicUser(user) })
}

export function logout(req, res) {
  res.clearCookie('token', cookieOptions)
  res.sendStatus(204)
}

// requireLogin has already put the user on the request.
export function me(req, res) {
  res.json({ user: req.user })
}

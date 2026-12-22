// The rules for account details, shared by sign up and the account page. Each ...Problem
// function returns what to tell the person, or null if the value is fine.
import bcrypt from 'bcryptjs'

export const MAX_EMAIL = 190 // what fits in the database

export const isText = (value) => typeof value === 'string'

// "  Ana@X.com " and "ana@x.com" are the same account.
export const cleanEmail = (email) => email.trim().toLowerCase()

export const nameProblem = (name) =>
  isText(name) && name.trim() && name.length <= 100 ? null : 'Enter your name (up to 100 characters)'

export const emailProblem = (email) =>
  isText(email) && email.includes('@') && email.length <= MAX_EMAIL ? null : 'Enter a valid email address'

// For a new password. Log in doesn't use this, so passwords from before it keep working.
export function passwordProblem(password) {
  if (!isText(password) || password.length < 8) return 'Use a password of at least 8 characters'
  // bcrypt ignores everything after 72 bytes. A Bangla letter takes 3, an emoji 4.
  if (bcrypt.truncates(password)) return 'That password is too long. Use up to 72 English letters or 24 Bangla ones.'
  return null
}

/** The :id in the URL, or null if it isn't a whole number. */
export const idFromUrl = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : null)

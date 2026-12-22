// Creates the first admin account from ADMIN_EMAIL and ADMIN_PASSWORD in .env.
// Run it with: npx prisma db seed   (safe to run again; every deployment does)
//
// Once there is an admin it changes nothing, so a password changed in the app stays changed.
// If the only admin is locked out, ask it to restore the account in .env:
//   npm run admin:reset     on your computer
//   ADMIN_RESET=true        in Render's environment, for one deployment. Remove it afterwards.
import bcrypt from 'bcryptjs'
import { prisma } from '../src/db.js'

const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_RESET } = process.env
const reset = process.argv.includes('--reset') || ADMIN_RESET === 'true'

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.log('ADMIN_EMAIL or ADMIN_PASSWORD is not set, so no admin was created.')
} else if (!reset && (await prisma.user.count({ where: { role: 'ADMIN' } })) > 0) {
  console.log('There is already an admin, so nothing was changed.')
} else {
  const email = ADMIN_EMAIL.trim().toLowerCase()
  const password = await bcrypt.hash(ADMIN_PASSWORD, 10)

  // Someone may already have signed up with this email. Their password is replaced and
  // their logins are ended, so they don't end up holding an admin account.
  await prisma.user.upsert({
    where: { email },
    update: {
      role: 'ADMIN',
      password,
      sessionVersion: { increment: 1 },
      suspendedAt: null,
      temporaryPasswordUntil: null,
    },
    create: { name: 'Admin', email, password, role: 'ADMIN' },
  })
  console.log(`Admin account ready: ${email}`)
}

await prisma.$disconnect()

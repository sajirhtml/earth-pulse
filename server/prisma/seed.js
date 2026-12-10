// Creates the first admin account from ADMIN_EMAIL and ADMIN_PASSWORD in .env.
// Run it with: npx prisma db seed   (safe to run again)
import bcrypt from 'bcryptjs'
import { prisma } from '../src/db.js'

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.log('ADMIN_EMAIL or ADMIN_PASSWORD is not set, so no admin was created.')
} else {
  const email = ADMIN_EMAIL.trim().toLowerCase()
  const password = await bcrypt.hash(ADMIN_PASSWORD, 10)

  // If someone already signed up with this email, their password is replaced too,
  // so they don't end up holding an admin account.
  await prisma.user.upsert({
    where: { email },
    update: { role: 'ADMIN', password },
    create: { name: 'Admin', email, password, role: 'ADMIN' },
  })
  console.log(`Admin account ready: ${email}`)
}

await prisma.$disconnect()

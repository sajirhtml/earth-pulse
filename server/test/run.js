// Runs the tests on a database of their own, so they never touch your real accounts.
//
//   npm test                         every test
//   npm test -- test/auth.test.js    one file
//
// The database is the one in .env with _test added to its name. It's created, and brought
// up to date with prisma/migrations, before the tests start.
import { execSync, spawnSync } from 'node:child_process'

const url = new URL(process.env.DATABASE_URL)
if (!url.pathname.endsWith('_test')) url.pathname += '_test'
const env = { ...process.env, DATABASE_URL: url.toString() }

try {
  execSync('npx prisma migrate deploy', { env, stdio: 'pipe' })
} catch (error) {
  console.error(`Could not prepare the test database. Is MySQL running?\n${error.stdout}${error.stderr}`)
  process.exit(1)
}

const chosen = process.argv.slice(2)
const files = chosen.length ? chosen : ['test/*.test.js', 'src/**/*.test.js']
// One file at a time, because they share the database.
const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { env, stdio: 'inherit' })
process.exit(run.status ?? 1)

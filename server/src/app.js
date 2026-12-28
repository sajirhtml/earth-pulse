// Builds the Express app and connects each group of routes to its URL.
// index.js starts it; the tests start their own copy.
import { fileURLToPath } from 'node:url'
import cookieParser from 'cookie-parser'
import express from 'express'
import airRoutes from './features/air/routes.js'
import landRoutes from './features/land/routes.js'
import waterRoutes from './features/water/routes.js'
import accountRoutes from './shared/accountRoutes.js'
import adminRoutes from './shared/adminRoutes.js'
import authRoutes from './shared/authRoutes.js'
import notificationsRoutes from './shared/notificationsRoutes.js'
import reportsRoutes from './shared/reportsRoutes.js'

export const app = express()

// Online, a request passes Cloudflare and two of Render's own proxies before it reaches us. With 3,
// req.ip is the visitor's address (the wrong-password limit counts by it), and the login cookie can
// be secure. A higher number would let visitors make up an address.
app.set('trust proxy', 3)
app.use(express.json()) // reads JSON request bodies into req.body
app.use(cookieParser()) // reads cookies into req.cookies

app.use('/api/auth', authRoutes)
app.use('/api/account', accountRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/notifications', notificationsRoutes)
app.use('/api/reports', reportsRoutes)
app.use('/api/air', airRoutes)
app.use('/api/water', waterRoutes)
app.use('/api/land', landRoutes)
app.use('/api', (req, res) => res.status(404).json({ error: 'No such API address' }))

// When deployed, this server also serves the built React app (the dist/ folder).
const dist = fileURLToPath(new URL('../../dist', import.meta.url))
app.use(express.static(dist))
app.use((req, res, next) => {
  if (req.method !== 'GET') return next()
  res.sendFile('index.html', { root: dist }) // any other address opens the app
})

// Anything that throws ends up here, so the browser always gets a JSON error.
// eslint-disable-next-line no-unused-vars -- Express needs all four arguments
app.use((error, req, res, next) => {
  const status = error.status || 500
  if (status >= 500) console.error(error)
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong on the server' : 'The request could not be read',
  })
})

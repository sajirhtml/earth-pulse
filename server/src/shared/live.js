// The live channel (Socket.IO): lets the server tell an open page that something changed.
// It only sends the name of what to fetch again. The data itself always comes from the normal
// /api addresses, so they alone decide who may see what, and a missed message loses nothing.
import cookieParser from 'cookie-parser'
import { Server } from 'socket.io'
import { accountFromToken } from './session.js'

const ADMINS = 'admins'
const roomOf = (userId) => `user ${userId}`
const RECHECK_DELAY_MS = 500

let io = null // stays null in commands, such as npm run demo:notify

/** Adds the channel to the web server. The browser's side is src/shared/live/. */
export function startLive(httpServer) {
  io = new Server(httpServer, { path: '/api/socket.io', serveClient: false })
  io.engine.use(cookieParser()) // the login cookie comes along when a page connects

  io.use(async (socket, next) => {
    let user
    try {
      ({ user } = await accountFromToken(socket.request.cookies.token))
    } catch (error) {
      console.warn(`Live channel: could not check a login: ${error.message}`)
      socket.conn.close() // the page tries again by itself after a few seconds
    }
    // Anyone may connect, but only someone who is fully logged in is put in a room.
    if (user && !user.mustChangePassword) {
      socket.data.userId = user.id
      socket.join(roomOf(user.id))
      if (user.role === 'ADMIN') socket.join(ADMINS)
    }
    next()
  })
}

export function stopLive() {
  io?.close()
  io = null
}

/** Tells every open page of one user to fetch something again, e.g. 'notifications'. */
export const sendToUser = (userId, event) => io?.to(roomOf(userId)).emit(event)

export const sendToAdmins = (event) => io?.to(ADMINS).emit(event)

/**
 * Call this after an account's role, password or access has changed. It closes that person's
 * connections. Their pages then ask the server who they are and connect again, so a new role
 * or a log out shows at once.
 */
export function recheckUser(userId) {
  // Not immediately: if they made the change themselves, the answer with their new login
  // cookie has to reach the browser first.
  setTimeout(() => io?.in(roomOf(userId)).disconnectSockets(true), RECHECK_DELAY_MS).unref()
}

/** The ids of everyone who has the app open. */
export function onlineUserIds() {
  const sockets = io ? [...io.of('/').sockets.values()] : []
  return new Set(sockets.map((socket) => socket.data.userId).filter(Boolean))
}

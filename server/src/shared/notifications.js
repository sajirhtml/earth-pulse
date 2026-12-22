// The notification center: messages for a user, from any module. They show under the bell in
// the top bar and are kept for a week.
import { prisma } from '../db.js'
import { cutText } from './input.js'
import { sendToUser } from './live.js'

const KEEP_MS = 7 * 24 * 60 * 60 * 1000
const CLEAN_UP_MS = 60 * 60 * 1000

/**
 * Tells these users something:
 *   await notify([userId], { module: 'water', title: 'EVER GIVEN has arrived', body: 'Port of Suez', target: mmsi })
 *
 * `module` and `target` say what pressing it opens: that module, which gets the target through
 * useOpenRequest() (src/shared/layers/layerContext.js). Without a module, `target` can be one
 * of our own pages, such as '/account'. Both are optional.
 *
 * Never throws: what it's about has already happened, and has to stay that way.
 */
export async function notify(userIds, { module = null, title, body = '', target = null }) {
  const message = {
    module,
    title: cutText(title, 120), // no longer than the table allows
    body: cutText(body, 1000),
    target: target == null ? null : String(target),
  }
  // One insert each, so an account deleted a moment ago doesn't cost everybody else the message.
  await Promise.all(
    userIds.map(async (userId) => {
      try {
        await prisma.notification.create({ data: { userId, ...message } })
        sendToUser(userId, 'notifications')
      } catch (error) {
        console.warn(`Could not notify user ${userId}: ${error.message}`)
      }
    }),
  )
}

/** Removes a user's messages about something that is gone, such as a plane they stopped watching. */
export async function removeNotifications(userId, module, target) {
  const { count } = await prisma.notification.deleteMany({ where: { userId, module, target: String(target) } })
  if (count) sendToUser(userId, 'notifications')
}

export const deleteOldNotifications = () =>
  prisma.notification.deleteMany({ where: { at: { lt: new Date(Date.now() - KEEP_MS) } } })

/** Deletes old ones now and every hour. Called once when the server starts. */
export function startCleanUp() {
  const cleanUp = () =>
    deleteOldNotifications().catch((error) => console.warn(`Could not delete old notifications: ${error.message}`))
  cleanUp()
  setInterval(cleanUp, CLEAN_UP_MS)
}

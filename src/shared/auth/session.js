// What the app knows about who is logged in, and how the server's answers change it.
// Plain functions with no React or network in them, so the rules can be tested.

/**
 * Before the server has answered for the first time.
 *   ready    we know whether someone is logged in
 *   failed   we asked, but couldn't reach the server yet
 *   user     who is logged in, or null
 *   pending  someone who logged in with a temporary password and has to replace it first
 */
export const UNKNOWN = { ready: false, failed: false, user: null, pending: null }

/** After a log in, a log out (null) or a change to the account. */
export function sessionFor(account) {
  // While they're pending `user` stays null, so nothing tries to load things the server
  // would refuse them.
  const pending = account?.mustChangePassword === true
  return { ready: true, failed: false, user: pending ? null : account, pending: pending ? account : null }
}

/**
 * After asking the server who we are. `answer` comes from fetchMe() in authApi.js.
 * `turn` goes up with every log in and log out, and `asked` is what it was when we asked.
 */
export function afterAnswer(session, answer, { asked, turn }) {
  if (asked !== turn) return session // out of date: they logged in or out in the meantime
  // A server that is down or restarting says nothing about our login, so keep it.
  if (answer.unknown) return session.ready ? session : { ...session, failed: true }
  return sessionFor(answer.loggedOut ? null : answer.account)
}

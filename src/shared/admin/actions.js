// What an admin can do with someone else's account. The server has the same rules and decides
// (server/src/shared/adminController.js); this is only about what to offer.
import { deleteUser, giveTemporaryPassword, updateUser } from './adminApi.js'

const PROMOTE = {
  label: 'Make admin',
  about: 'They can manage accounts, answer problem reports and send announcements.',
  question: (name) => `Make ${name} an admin?`,
  run: (id) => updateUser(id, { role: 'ADMIN' }),
  done: (name) => `${name} is now an admin`,
}
const DEMOTE = {
  label: 'Take away admin rights',
  about: 'They become an ordinary user and keep everything they saved. Only then can they be suspended or deleted.',
  question: (name) => `Take away admin rights from ${name}?`,
  run: (id) => updateUser(id, { role: 'USER' }),
  done: (name) => `${name} is no longer an admin`,
}
const TEMPORARY_PASSWORD = {
  label: 'Give a temporary password',
  about: 'For someone who forgot theirs. It logs them out everywhere, and they choose a new password when they log in.',
  question: (name) => `Give ${name} a temporary password?`,
  run: giveTemporaryPassword, // returns the password, which ManageDialog shows
}
const SUSPEND = {
  label: 'Suspend',
  about: 'It logs them out, and they can’t log in until you reactivate the account. Nothing is deleted.',
  question: (name) => `Suspend ${name}?`,
  danger: true,
  run: (id) => updateUser(id, { suspended: true }),
  done: (name) => `${name} is suspended`,
}
const REACTIVATE = {
  label: 'Reactivate',
  about: 'They can log in again, and everything they saved is still there.',
  question: (name) => `Reactivate ${name}?`,
  run: (id) => updateUser(id, { suspended: false }),
  done: (name) => `${name} can log in again`,
}
const DELETE = {
  label: 'Delete account',
  about: 'The account and everything they saved are deleted for good. This can’t be undone.',
  question: (name) => `Delete the account of ${name}?`,
  danger: true,
  run: deleteUser,
  done: (name) => `The account of ${name} is deleted`,
}

/** The actions that make sense for this account as it is now. */
export function actionsFor({ role, suspended }) {
  if (role === 'ADMIN') return [DEMOTE]
  if (suspended) return [REACTIVATE, TEMPORARY_PASSWORD, DELETE]
  return [PROMOTE, TEMPORARY_PASSWORD, SUSPEND, DELETE]
}

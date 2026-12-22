# Shared team work: accounts, admin, notifications and a home dashboard

## Context

The requirements list shared work nobody has built: profile editing, admin screens, a notification center, a real-time channel and a combined home dashboard. A limit on repeated logins is also missing. The database already has two roles, User and Admin, but the app looks the same for both. This plan finishes that work and makes the two kinds of users real.

**Decisions:** the dashboard is a full page opened from a Home button, admins review problem reports that users send in, and visitors keep the live map.

**Problems in today's code that this also fixes**
- Every deployment resets the admin's password to `ADMIN_PASSWORD`, because `deploy:db` runs `prisma/seed.js`. That would undo a password changed in the app.
- Changing a password can't log out other devices, because the login token holds only a user id.
- Login answers about 170 ms faster for an unknown email, which reveals who has an account.
- If the server can't be reached when the page loads, the app acts as if you're logged out.
- `npm test` runs on the real `earth_pulse` database.

## Who can do what

| | Visitor | User | Admin |
|---|---|---|---|
| Live map, search, follow, module tiles on Home | yes | yes | yes |
| Watchlist, areas, notifications, problem reports | no | own only | own only |
| Change name, email and password, log out other devices, delete own account | no | yes | yes, but the last admin can't delete theirs |
| Users, reports and announcements pages | no | refused | yes |

Signing up always makes a User. The first admin comes from `.env`; admins can promote others.

## How it behaves

**Accounts**
- Changing the email or password, or deleting the account, needs the current password. Changing the name doesn't.
- A new password logs out every other device but not the browser you're using.
- New passwords are 8 characters to 72 bytes, because bcrypt ignores anything past 72 bytes. Login doesn't check this, so existing passwords keep working.
- Forgotten password: there's no email service, so an admin issues a temporary one. It's shown once, works for 24 hours, and must be replaced before doing anything else.

**Login limit:** 5 wrong passwords for one account from one address, then a 15-minute wait. Also 50 tries for one account from anywhere. The same limit covers the places that ask for your current password. There's no limit by address alone: a whole lab can share one address, and we couldn't confirm which address Render passes to the app.

**Admins**
- They can change a role, suspend or reactivate, issue a temporary password, and delete an account. Each asks for confirmation.
- They can't do any of this to themselves. For another admin they can only remove admin rights. So one admin always remains, even if two remove each other at the same moment.
- They see how many things a person has saved, never the names or notes.
- They read, answer and close problem reports, and can send an announcement to everyone.
- Admins get a notification for each new report. Users get one when their report is answered or their role changes.

**Notifications:** a bell in the top bar and a pop-up on the globe, for all modules, working even with Air off. Air's notifications move there and its card leaves the Air panel. They're kept 7 days, as now.

**Live updates:** Socket.IO only tells a page "fetch this again"; the data always comes from the normal addresses. A missed message loses nothing, and the 30-second check stays as a safety net. A promotion or suspension shows in that person's open browser within about a second.

**Home (`/home`):** one tile per module (on or off, live status, count), your aircraft, a traffic chart for a saved area, and your latest notifications. Admins also see open reports and user counts. Visitors see the tiles and a log in prompt.

## Rules for the build

- Plain JavaScript in short files that each of us can explain in a viva. The only new packages are `socket.io` and `socket.io-client`.
- Don't edit `features/water/` or `features/land/`. Reuse the design tokens and shared classes.
- `POST /api/auth/signup` and `/login` keep their current answers, so the Assignment 03 collection stays correct.
- A wrong current password answers 403, not 401: the app reads 401 as "your login ended".
- Sort notifications by time, not id, because TiDB's ids don't always increase.

## Build order

Four branches, each built on the one before and each leaving the app working. Tests are written first. Docs change in the same branch as the code they describe.

### Stage 1: accounts (`shared/accounts`)

1. **Separate test database.** New `server/test/run.js` adds `_test` to the database name, runs `prisma migrate deploy`, then the tests (extra arguments pick files). `startServer()` in `test/helpers.js` refuses any other database.
   - *Check:* the 92 existing tests pass, and row counts in `earth_pulse` don't change.
2. **Sessions.** Migration `add_account_controls` adds `suspendedAt`, `temporaryPasswordUntil`, `sessionVersion` (default 0) and `lastLoginAt` to `User`.
   - New `shared/session.js`: `startSession(res, user)`, `publicUser(user)`, `accountFromToken(token)` returning `{ user }` or `{ error }`. `publicUser` adds `mustChangePassword: true` only while a temporary password is in use.
   - `requireLogin.js`: `identify` checks who is asking. `requireLogin` also refuses while a temporary password is in use.
   - A suspended person is told so in a browser that was logged in (`suspendedAt` is checked before `sessionVersion`) and at log in after the right password. A wrong password still says only "Wrong email or password".
   - *Tests:* today's tokens still work; raising `sessionVersion` ends old logins; both suspension messages; a temporary password allows only `/me`, log out and choosing a new one, and stops working after 24 hours.
3. **Login limit.** New `shared/limiter.js`: `createLimiter({ max, windowMs, now })` with `take(key)` (seconds to wait, or 0) and `forget(key)`. The try is counted before the password check. Unknown emails are compared with a dummy hash.
   - Tries are counted against the account the database found, not the text typed: MySQL treats `ána@x.com` and `ana@x.com` as the same email, so spellings would give extra tries.
   - The account-and-address limit comes first, and tries it refuses don't count toward the 50. Otherwise one browser could lock someone out everywhere.
   - *Tests:* the sixth try gets 429 and `Retry-After`, even with the right password; the same for an email with no account; an accented spelling gets no extra tries; 60 tries from one address leave the owner able to log in from another; of 10 sent at once only 5 are checked.
4. **Account addresses and page.** `shared/validation.js` is shared by sign up and profile. New `shared/accountController.js` and `accountRoutes.js`.
   - New `shared/adminLock.js`: `withAdminLock(actorId, targetId, change)` starts a transaction, locks the admin rows (`SELECT … FOR UPDATE`), and calls `change(tx, { actor, target, adminCount })` with those rows as they are now. It decides nothing itself. Deleting your own account checks "not the last admin"; the admin actions in stage 3 check "still an admin". So two admins leaving at once can't leave none.
   - App: `shared/auth/AuthProvider.jsx` gains `ready` and `refresh()`, and keeps other tabs in step. The name in the top bar becomes a menu. New `/account` page.
   - After logging in with a temporary password, `useAuth().user` stays null and only the "choose a new password" dialog opens. Otherwise the watchlist and areas would load once, be refused, and stay broken until a reload.
   - What a `/me` answer does is decided in a plain function, `shared/auth/session.js`, with its own tests: 401 logs out; no connection or a 5xx keeps what we know and tries again; an answer older than the last log in, log out or password change is ignored. A 401 from any other request only asks `/me` again.
   - Shared pieces: `shared/api.js` (Air's `call()`, moved), `ui/Dialog.jsx`, `ui/useSubmit.js`, `ui/NoticeProvider.jsx` (short messages), and `nav/` (`usePath()`, `go()`, `Link`, `Page`: a small history hook, no router library). Pages cover the globe, which stays loaded and `inert`.
   - *Tests:* taken email gets 409; email change without the password gets 403; a second login ends after a password change and the first continues; a user can delete their account; the last admin can't, and of two admins deleting theirs at once one stays.
5. **Seed.** It creates the admin only when there is none. Restoring the one in `.env` has to be asked for: `npm run admin:reset` locally, or `ADMIN_RESET=true` for one deployment on Render. Both also end that account's old logins and lift a suspension or temporary password.
   - *Tests:* running it twice keeps a changed password; it still takes over a non-admin account that uses the admin email, and that person's old cookie then gets 401; the reset restores the password.

### Stage 2: live channel and notifications (`shared/notifications`)

1. **Channel.** New `shared/live.js`: `startLive(httpServer)`, `stopLive()`, `sendToUser(userId, event)`, `sendToAdmins(event)`, `recheckUser(userId)`, `onlineUserIds()`. Path `/api/socket.io`. `index.js` switches to `http.createServer(app)`, and the proxy in `vite.config.js` gets `ws: true`.
   - `recheckUser` closes that person's connections half a second later, so a reply carrying a new login cookie arrives first. Their page then asks `/me` again and reconnects.
   - Visitors can connect but receive nothing personal. Sending never throws, because Air's recorder uses it.
2. **Notification table.** Migration `add_notifications` creates `Notification` (`userId`, `module`, `title`, `body`, `target`, `read`, `at`), copies the `AirNotification` rows across, then drops that table. New `shared/notifications.js`: `notify(userIds, { module, title, body, target })` and an hourly clean-up, started by `index.js` so commands and tests can still finish.
   - Air: `notifier.js` and `demoNotification.js` call `notify()`. Removing an aircraft from the watchlist removes its notifications. Air's own notification addresses and components go.
   - *Tests:* the `becameActive` tests stay as they are; people read and mark only their own; week-old ones are deleted; a ping reaches the right person only; suspending closes the connection.
3. **App.** `LiveProvider` with `useLive(event, handler)`, `NotificationsProvider`, the bell, the list and the pop-up.
   - Pressing a notification turns its module on and sends it an open request (`useOpenRequest` in `layerContext.js`). Air answers by following the aircraft, so it can't pick a different plane while the map moves. If the aircraft has gone quiet, it says so. The request is cleared only once answered, because in development React starts a newly opened layer twice.

### Stage 3: admin (`shared/admin`)

1. **Users.** Every change goes through `withAdminLock` and checks that the person making it is still an admin. `notify()`, live messages and `recheckUser()` run only after the change is saved: a notification needs the user's row, which the lock is holding, so sending it earlier would hang.
   - *Tests:* 401 and 403 for visitors and users; search, filter and pages; nobody can change themselves; two admins removing each other at once leaves exactly one; deleting removes the person's saved items, and works for a former admin who closed reports or sent announcements; a temporary password must be replaced after logging in.
2. **Reports and announcements.** Migration `add_reports_and_announcements`:
   - `Report`: `userId` (deleted with the account), `topic`, `message`, `answer`, `closedAt`, `closedById` (emptied if that admin is deleted), `createdAt`.
   - `Announcement`: `title`, `body`, `sentById` (emptied the same way), `createdAt`. `Notification` gains `announcementId`, so deleting an announcement removes it from everyone's list.
   - Topics: Air, Water, Land, account, other. Up to 1,000 characters and 5 open reports per person.
   - *Tests:* people see only their own reports; the sixth open one is refused; closing twice gets 409 and keeps the first answer; an announcement reaches everyone who isn't suspended.
3. **Pages.** `/admin` (users), `/admin/reports` and `/admin/announcements`, with a row of counts on top. "Manage" opens a dialog with the actions and what each does. "Report a problem" is in the user menu, and your reports and their answers are on the account page.

### Stage 4: home (`shared/home`)

- New `shared/home/HomePage.jsx` and a Home button beside Air, Water and Land. Pressing a module from a page returns to the map with it on.
- `useReportStatus` accepts an optional `summary` ("49 aircraft in view"), and `layer.js` an optional `Dashboard` component. Air gets `AirDashboard.jsx`.
- Water's tile says "On, live" instead of a count until Member 2 adds one `summary` line, because this work doesn't edit their folder. The same goes for Land. The guide gives them the line.
- Final pass over `CLAUDE.md`, `README.md`, the live-edit, deploy, and Water and Land guides, and the "Socket.IO channel is planned" line in the requirements document. This includes parts already out of date, such as Water and Land being "Not started".

## New addresses

| Address | Who | Does |
|---|---|---|
| `PUT /api/account`, `PUT /api/account/password` | user | change profile, change password |
| `POST /api/account/logout-others`, `POST /api/account/delete` | user | log out other devices, delete account |
| `GET /api/notifications`, `POST /api/notifications/read` | user | list, mark read |
| `GET`, `POST /api/reports` | user | own reports, send one |
| `GET /api/admin/stats`, `GET /api/admin/users?q&show&page` | admin | counts, 20 accounts per page |
| `PATCH`, `DELETE /api/admin/users/:id`, `POST …/temporary-password` | admin | role or suspension, delete, temporary password |
| `GET /api/admin/reports`, `POST /api/admin/reports/:id/close` | admin | review, answer and close |
| `GET`, `POST /api/admin/announcements`, `DELETE …/:id` | admin | list, send, withdraw |

## Main files changed

- **Server:** `prisma/schema.prisma`, `prisma/seed.js`, `src/index.js`, `src/app.js`, `src/shared/` (auth, admin and new files), `src/features/air/{notifier,recorder,watchlistController,demoNotification,routes}.js`, `test/helpers.js`
- **App:** `src/main.jsx`, `src/App.jsx`, `src/App.css`, `src/shared/auth/`, `src/shared/layers/{layerContext.js,LayerToggle.jsx}`, `src/features/air/{AirLayer.jsx,layer.js,api.js,air.css}`, `vite.config.js`

**Reused:** `popupFor` and `whenLabel` (with their tests) and the polling in Air's `useNotifications.js`; `follow()` in `useFollow.js` and `fetchOneAircraft()`; `useWatchlist()`, `watchStatus()`, `entryTitle()` and `TrafficCard` (with a new read-only option) for the dashboard; `LayerErrorBoundary`; the dialog pattern in `AuthForm.jsx`.

## Most likely to go wrong

1. The server restarts while pages are open: nobody should look logged out, and live updates should resume.
2. A password change logs out the tab that made it, or another tab in the same browser.
3. A slow `/me` answer arrives after log out and logs the page back in.
4. A notification opens the wrong plane when Air was off.
5. Menus open underneath the side panel, which comes after the top bar at the same `z-index`. They use the browser's `popover`, which is always on top.

## Verification

- **Each stage:** `npm run lint`, `npm run build`, the client tests, and `npm test` in `server/`.
- **In real Chrome, two separate browsers (admin and user), on the test database** (`DATABASE_URL` set for the server and for `demo:notify`, so neither touches a real account):
  - Promote: the Admin entry appears in the other browser without a reload. Suspend: that browser is logged out and told why.
  - Send an announcement and answer a report: both pop up in the other browser at once.
  - Change a password: this browser stays logged in and the other doesn't.
  - Stop the server for 10 seconds and start it again: nobody is logged out.
  - Run `npm run demo:notify` with Air off: the pop-up appears within 30 seconds, and Show follows the right aircraft.
  - Open and refresh `/admin` as admin, as user and logged out.
- **Screenshots** of the map, home, account and admin at 1440, 1024 and 390 px, with long names.
- **Not testable from here:** Render and TiDB. After the first deploy, check that live updates connect.

## Left out

- Email verification and reset links, a log of admin actions, a limit on sign-ups, and aircraft positions over the live channel.
- Sign up still says when an email is taken. Hiding that needs an email service.
- The login limit and "who is online" live in the server's memory. They reset when it restarts and assume one server, which is what runs on Render.

## After pulling

Run `npm install` in both folders and `npx prisma migrate dev` in `server/`. The three migrations keep every account, watchlist and history.

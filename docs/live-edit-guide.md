# Making a live change

For the exam: how the app fits together, and one change worth practising until you can do it without looking.

## Start everything

1. Open **XAMPP Control Panel** and press **Start** next to MySQL.
2. Terminal 1:
   ```sh
   cd server
   npm run dev
   ```
   Wait for `Earth Pulse server on http://localhost:3000`.
3. Terminal 2, in the project folder:
   ```sh
   npm run dev
   ```
4. Open <http://localhost:5173>.

To see the database, press **Admin** next to MySQL in XAMPP and open `earth_pulse`.

**First time on a new computer:** run `npm install` in the project folder and in `server/`, copy `server/.env.example` to `server/.env` and fill it in, then in `server/` run `npx prisma migrate dev` and `npx prisma db seed`.

## What each file does

**Server** (`server/`)

| File | What it does |
|---|---|
| `prisma/schema.prisma` | Describes the database tables. |
| `prisma/migrations/` | The SQL that Prisma wrote for each change to the tables. |
| `prisma/seed.js` | Creates the admin account from `.env`, if there is no admin yet. |
| `src/index.js` | Starts the server, the live channel and the jobs that run on a timer. |
| `src/app.js` | Connects each group of URLs to its routes file. |
| `src/db.js` | The connection to the database. |
| `src/shared/authRoutes.js` | Says which function runs for each login URL. |
| `src/shared/authController.js` | The functions themselves: sign up, log in, log out. |
| `src/shared/session.js` | Makes and checks the login cookie, and says which fields of an account the browser gets. |
| `src/shared/requireLogin.js` | Turns away anyone who isn't logged in, or isn't an admin. |
| `src/shared/validation.js` | The rules for names, emails and new passwords. |
| `src/shared/passwordCheck.js` | Compares a password, and makes people wait after too many wrong ones (`limiter.js` counts them). |
| `src/shared/accountRoutes.js`, `accountController.js` | Your own account: change it, log out other devices, delete it. |
| `src/shared/adminLock.js` | Makes sure one admin always stays, even if two leave at the same moment. |
| `src/shared/adminRoutes.js` | The addresses that only admins can use. |
| `src/shared/adminController.js` | Managing accounts: search, change a role, suspend, delete, give a temporary password. |
| `src/shared/reportsRoutes.js`, `reportsController.js` | Problem reports: people send them, admins answer and close them. |
| `src/shared/announcementsController.js` | A message from an admin to everyone. |
| `src/shared/input.js` | Small helpers for what the browser sends: is it text, which id, which page of a long list. |
| `src/shared/live.js` | Tells open pages that something changed, so they fetch it again (Socket.IO). |
| `src/shared/notifications.js` | `notify()`, which any module calls to tell a user something. Also deletes old notifications. |
| `src/shared/notificationsRoutes.js`, `notificationsController.js` | A user's notifications: list them and mark them read. |
| `src/features/air/controller.js` | Answers the live aircraft URLs: an area, one aircraft, or a search. |
| `src/features/air/feeds.js` | Asks adsb.fi and adsb.lol for aircraft, and remembers each answer for a few seconds. |
| `src/features/air/input.js` | Checks what the browser sent, for all the Air controllers. |
| `src/features/air/snapshots.js` | Saves the last feed answer for each area in `AirSnapshot`, and finds one to send when both feeds are down. |
| `src/features/air/recorder.js` | Once a minute, saves where watched aircraft are, for replaying later. |
| `src/features/air/sampler.js` | Every five minutes, counts the planes flying in each saved area, for the charts. |
| `src/features/air/regionsController.js` | A user's saved areas: list, add, delete, and their traffic counts. |
| `src/features/air/notifier.js` | Notices when a watched aircraft becomes active and notifies the people watching it. |
| `src/features/air/demoNotification.js` | For demos: `npm run demo:notify` makes a notification appear straight away. |
| `src/features/air/watchlistController.js` | A user's saved aircraft: list, add, edit, delete, and where they are now. |
| `src/features/water/controller.js` | Fetches live ships in an area, or one ship's details, from Open Waters. |
| `src/features/land/controller.js` | Finds the address of a place, from OpenStreetMap. |

**Website** (`src/shared/`)

| File | What it does |
|---|---|
| `auth/AuthForm.jsx` | The pop-up form for logging in and signing up. |
| `auth/AuthButton.jsx` | "Log in" in the top bar, or your name. |
| `auth/UserMenu.jsx` | The menu that opens from your name. |
| `auth/AuthProvider.jsx` | Remembers who is logged in. |
| `auth/session.js` | The rules for what an answer from the server does to the login. |
| `auth/authContext.js` | `useAuth()`, so any component can ask who is logged in. |
| `auth/authApi.js` | Sends the log in requests to the server. |
| `api.js` | `call()`, which every request to our server goes through. |
| `account/AccountPage.jsx` | The page where you change your account. |
| `admin/` | The admin pages. `AdminPage.jsx` has the tabs and counts; `actions.js` says what an admin can do with an account. |
| `reports/` | The "Report a problem" form, and your own reports on the account page. |
| `nav/` | Pages with their own address, opened over the globe. `pages.js` lists them. |
| `ui/` | Shared pieces: the pop-up, the menu, form handling and short messages. `Rolling.jsx` is a number whose digits turn; `useCursorLight.js` tells the glass where the mouse is. |
| `time.js` | Writes a date the way people read it, such as "Yesterday 23:00". |
| `live/` | Keeps the connection to the live channel. `useLive()` runs a function when the server says something changed; `useLiveData()` loads a list and keeps it up to date. |
| `notifications/` | The bell with its list, and the pop-up over the globe. |
| `home/HomePage.jsx` | The home page: a tile for each module, then your own things. |
| `map/` | The globe, and the hooks that modules draw on it with. `orbit.js` flies the camera when the app opens and when a page opens or closes; `space.js` draws the stars, the light on the globe's edge and the ring. |
| `layers/` | How the modules (Air, Water, Land) plug into the app. `registry.js` lists them; `layerContext.js` has the hooks they use to share the selection and report how they're doing. |

## What happens when someone signs up

1. `AuthForm.jsx` collects every input in the form (`ui/useSubmit.js` does that for all our forms).
2. `authApi.js` sends them to `POST /api/auth/signup`.
3. `authRoutes.js` sees that URL and calls `signup`.
4. `authController.js` checks the input, hashes the password and calls `prisma.user.create`.
5. Prisma turns that into an SQL `INSERT` and MySQL saves the row.
6. The server sends back the user and a login cookie, and the top bar shows the name.

Almost every feature follows this path: **form → request → route → controller → Prisma → database**.

## Practice change: add a phone number to sign-up

Four steps: table, migration, server, form.

### 1. Add the column

In `server/prisma/schema.prisma`, add one line inside `model User`:

```prisma
model User {
  id        Int      @id @default(autoincrement())
  name      String
  email     String   @unique
  password  String // a hash made with bcryptjs, never the password itself
  phone     String?
  role      Role     @default(USER)
  // ... the rest stays as it is
}
```

The `?` means it may be empty, so the accounts that already exist are still valid.

### 2. Update the database

In terminal 1, press **Ctrl+C** to stop the server, then:

```sh
npx prisma migrate dev --name add_phone
npm run dev
```

The `phone` column now shows in phpMyAdmin.

### 3. Save it on the server

In `server/src/shared/authController.js`, inside `signup`, change two places.

Read it from the request:

```js
  const { name, email, password, phone } = req.body ?? {}
```

Save it, by adding one line to `data`:

```js
      data: {
        name: name.trim(),
        email: cleanEmail(email),
        password: await bcrypt.hash(password, 10),
        lastLoginAt: new Date(),
        phone: phone || null,
      },
```

### 4. Add it to the form

In `src/shared/auth/AuthForm.jsx`, paste this just above the Email `<label>`:

```jsx
        {isSignup && (
          <label>
            Phone
            <input name="phone" type="tel" />
          </label>
        )}
```

The `name="phone"` has to match what the server reads. Sign up with a number, then look in phpMyAdmin: it's there.

### If you're also asked to show it

1. In `server/src/shared/session.js`, add `phone` to `publicUser`, in both lists:
   ```js
   export function publicUser({ id, name, email, role, phone, temporaryPasswordUntil }) {
     const user = { id, name, email, role, phone }
   ```
2. In `src/shared/auth/UserMenu.jsx`, show it under the email:
   ```jsx
   <small>{user.email}</small>
   <small>{user.phone}</small>
   ```

## When something goes wrong

| You see | Do this |
|---|---|
| `Can't reach database server at localhost:3306` | Start MySQL in XAMPP. |
| `EPERM: operation not permitted` during `migrate dev` | The server is still running. Press Ctrl+C, then run it again. |
| `Unknown argument 'phone'` | The migration didn't run, or the server wasn't restarted. Redo step 2. |
| `EADDRINUSE` (port 3000 in use) | Another copy of the server is running. Close the other terminal. |

## Questions you may be asked

**Why is the password hashed?** So that someone who reads the database still doesn't know anyone's password. At login, `bcrypt.compare` hashes what you typed and compares it with the stored hash.

**How does the server know who I am?** At login it puts your user id in a token, signs it with `JWT_SECRET` and sends it as a cookie. The browser sends the cookie with every request. If anyone changes the token, the signature no longer matches and it's rejected.

**How does changing a password log out other devices?** The token also holds a number, `sessionVersion`, and so does the user's row. Changing the password raises the number in the row. Tokens with the old number are refused from then on, and the browser that changed the password gets a new one.

**What stops someone from guessing passwords?** After 5 wrong ones for an account from one address, the server makes that address wait 15 minutes. It counts a try before checking it, so sending many at once doesn't help.

**Why does a wrong email give the same message as a wrong password?** So nobody can find out who has an account. For an unknown email the server compares with a made-up password, so the answer takes just as long.

**Can the app end up without an admin?** No. Before the last admin could leave, the server locks the admin rows in the database (`SELECT … FOR UPDATE`), counts them and refuses. If two admins leave at the same moment, the second waits for the first and then sees they're the only one left.

**Can a page script steal the cookie?** No. It's `httpOnly`, so JavaScript on the page can't read it.

**What does Prisma do?** It lets us write `prisma.user.findUnique(...)` in JavaScript and turns it into SQL.

**What is a migration?** A saved SQL file for one change to the tables. Running the same files in order gives every computer, and the online database, the same tables.

**How is an admin page protected?** Two checks run before it: `requireLogin` (who are you?) and `requireAdmin` (is your role `ADMIN`?). Not logged in gets 401; logged in but not an admin gets 403. The page also shows other people a message instead of its content, but anyone can change a page in their own browser. The check on the server is the one that counts.

**What can an admin do, and what not?** Make someone an admin or take that away, suspend, delete, and give a temporary password. They can't do any of it to their own account there, and all they can do to another admin is take away the admin rights. They see how many aircraft someone saved, not which ones, and nobody's password.

**Two admins answer the same report at the same moment. What happens?** The update only touches a report that is still open (`where: { id, closedAt: null }`). The database does one first. The second finds nothing left to change, so that admin is told it's already closed, and the first answer stays.

**How does a notification show up without reloading the page?** The page keeps a connection to the server open (Socket.IO). When there's something new, the server sends one word, `notifications`, and the page asks `GET /api/notifications` for the list. The data never travels over that connection, so the normal login check always applies. The page also asks every 30 seconds, in case the connection was down.

**How does the home page know what each module is doing?** Each module reports it with `useReportStatus`: live or not, when, and a few words such as "49 aircraft in view". `App.jsx` keeps the latest report of each module. The top bar uses it for the coloured dots, and the home page for its tiles. Your own aircraft on that page come from Air itself, which names a component for it (`Dashboard`) in `layer.js`. So the home page works for a new module without being changed.

**Which animation library do you use?** None. Things that appear, slide or fade are CSS. The camera flights are MapLibre's own `flyTo` and `easeTo`. The stars and the ring are drawn on a canvas that lies behind the map, each time the camera moves.

**How does the ring know how big the globe is on the screen?** It's a right-angled triangle: the camera, the middle of the Earth, and the point where a line from the camera just touches the globe. The camera's distance follows from its angle of view and the height of the map, the globe's radius from the zoom. The drawing and the formula are at the top of `src/shared/map/space.js`.

**The feed is asked every 15 seconds. How can the planes move all the time?** Between two answers the map works out where each plane should be by now: where it was, plus its speed times the time since then, along its heading. When the next answer comes in, the plane closes the small gap in a second and a half (`glide.js`). The cards keep showing what was really reported.

**Isn't that making up data?** It's an estimate, and the card says so. It never looks further than a minute ahead, planes on the ground and saved positions don't move, and nothing estimated is saved or used for an alert.

**How do the icons stay sharp at every size and angle?** `sdfIcon` doesn't give MapLibre a picture of the plane or ship, but for every pixel how far it is from the outline, positive inside and negative outside. From that the graphics card can draw a smooth edge at any size, in any colour, with a dark line around it. The distances are worked out once per icon, in `src/shared/map/distances.js`.

**What if someone opens and closes a page quickly, while the camera is still flying?** `orbit.js` keeps the place to come back to from the moment the camera leaves until it has landed again. Turning around halfway doesn't change it, so you always end up where you were.

**Why does the server fetch the aircraft instead of the browser?** The aircraft feeds don't allow requests from web pages, and the server can share one answer between everyone looking at the same region. It rounds each view to a half-degree grid (about 50 km) and keeps the answer for 15 seconds, so the feed isn't asked once per visitor.

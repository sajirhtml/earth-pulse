# Earth Pulse backend: design

Date: 2026-12-10. Status: waiting for approval.

## Why

The app has no backend. That blocks Assignment 03 (APIs with database connectivity), the Backend and Database marks for every feature, all CRUD features and the live modification exam. A deployed copy also shows only demo aircraft, because the aircraft feeds are reached through Vite's development proxy.

## What we're building

1. An Express server with a MySQL database, accessed through Prisma.
2. Sign up, log in, log out, and two roles: User and Admin.
3. The aircraft feed moved onto the server, so the deployed app shows live planes.
4. One public link where the whole app works.
5. A short guide to making a live change, for exam practice (`docs/live-edit-guide.md`).

## Not in this piece

- Profile editing and admin screens. They are shared work that comes next.
- The aircraft watchlist and any other module feature.
- Socket.IO, notifications, Google login, password reset.
- Tailwind and DaisyUI.

## What would make this a failure

- Code that a team member can't explain line by line in a viva.
- A small change, such as adding a field, that needs edits in many places.
- An app that works on a laptop but not at the public link.

## Constraints

- The local database is XAMPP's MariaDB 10.4.32, so we use **Prisma 6**. Node is version 24.
- Hosting must be free. The course bans Supabase, Firebase and core PHP.
- Each member is graded on their own commits. Teammates' files are not moved or renamed.
- Plain JavaScript, few libraries, no secrets in Git.

## Approaches considered

| Approach | Good | Bad |
|---|---|---|
| **Express + Prisma + MySQL (chosen)** | XAMPP and phpMyAdmin are already familiar. A schema change is one line plus one command. | The requirements document says PostgreSQL. Free online MySQL means TiDB, which is compatible with MySQL but not identical. |
| Express + Prisma + PostgreSQL | Matches the submitted document. | A new database and tool to learn before the exam. |
| Express + hand-written SQL + MySQL | Plain SQL, nothing hidden. | More code to edit for each change, and everyone's database has to be updated by hand. |

## How it works

### Folders

The React app stays where it is. The server is a new folder with its own `package.json`.

```
server/
├── package.json
├── .env.example            # copy to .env (.env is never committed)
├── prisma/
│   ├── schema.prisma       # the database tables
│   └── seed.js             # creates the first admin account
└── src/
    ├── index.js            # starts Express and connects the routes
    ├── db.js               # the database connection
    ├── shared/             # login, roles
    │   ├── authRoutes.js       # which URL runs which function
    │   ├── authController.js   # what each function does
    │   ├── requireLogin.js     # blocks visitors who aren't logged in or aren't admins
    │   └── adminRoutes.js
    └── features/
        ├── air/            # Member 1: routes.js, controller.js
        ├── water/          # Member 2: empty starter, already connected
        └── land/           # Member 3: empty starter, already connected
src/shared/auth/            # React: login button and form
```

Every request follows the same path: **route → controller → Prisma → database**. A new feature copies that pattern inside its own folder.

### Database

One table for now. Later tables are prefixed by module (`AirWatchlist`, `WaterZone`, `LandPlace`).

```prisma
model User {
  id        Int      @id @default(autoincrement())
  name      String
  email     String   @unique
  password  String   // a hash made with bcryptjs, never the password itself
  role      Role     @default(USER)
  createdAt DateTime @default(now())
}

enum Role {
  USER
  ADMIN
}
```

### API

| Request | Who | Does |
|---|---|---|
| `POST /api/auth/signup` | anyone | Creates a User account and logs it in. Rejects a used email or a password under 8 characters. |
| `POST /api/auth/login` | anyone | Checks the password and logs in. |
| `POST /api/auth/logout` | anyone | Logs out. |
| `GET /api/auth/me` | logged in | Returns your name, email and role. |
| `GET /api/admin/users` | admin | Lists accounts. Shows that roles work. |
| `GET /api/air/aircraft?lat=&lon=&radius=` | anyone | Returns aircraft near a point, and which feed they came from (`{ source, aircraft }`). |

Errors use normal status codes (400, 401, 403, 409, 502) with a readable message. Password hashes are never sent back.

**Staying logged in:** after login the server sets a signed token (JWT) in a cookie that page scripts can't read. It lasts 7 days. Nothing is held in server memory, so a server restart doesn't log anyone out. The role is read from the database on each protected request. The cookie is `sameSite: 'lax'`; online it is also `secure`, which needs `app.set('trust proxy', 1)` because Render sits in front of the server.

**First admin:** `seed.js` creates it from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. Signing up never creates an admin.

### Aircraft route

The server asks adsb.fi first and adsb.lol if that fails, as the browser does today. It keeps each answer for 15 seconds, so several visitors looking at the same area cause one outside request. If both feeds fail it answers 502 and the app shows demo aircraft, as it does now. Turning the raw data into aircraft stays in `aircraft.js`, so the React side barely changes.

### Screens

The map stays open to everyone. Login is only needed for personal features. A "Log in" button in the top bar opens a form in the existing glass style, with a switch to "Sign up". Once logged in, the top bar shows your name and "Log out".

### Running it on a laptop

1. Start MySQL in the XAMPP control panel.
2. First time only, in `server/`: `npm install`, copy `.env.example` to `.env`, `npx prisma migrate dev`, `npx prisma db seed`.
3. Terminal 1, in `server/`: `npm run dev` (port 3000).
4. Terminal 2, in the project root: `npm run dev` (port 5173). Vite passes `/api` requests to the server.

### Deploying

- **Database:** TiDB Cloud Starter (free). Its connection address needs `?sslaccept=strict`.
- **App:** one free Render web service. It builds the React app, and Express serves both the pages and the API from one address.
- Table changes reach the online database with `prisma migrate deploy`, run during the Render build. `migrate dev` is only for laptops.
- Settings kept on Render: `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

Creating the TiDB and Render accounts has to be done by a team member.

## A live change, as in the exam

Example: "add a phone number to sign-up."

1. `schema.prisma`: add `phone String?` to `User`.
2. Stop the server, run `npx prisma migrate dev --name add_phone`, start it again. The column appears in phpMyAdmin.
3. `authController.js`: read `phone` from the request and save it.
4. The React sign-up form: add the input.

The exam runs against XAMPP, so it doesn't depend on the internet connection.

## Risks

| Risk | What we do |
|---|---|
| Prisma 6 has not been tried on this laptop's MariaDB and Node versions. | The first build step creates the table and reads from it. Stop there if it fails. |
| TiDB behaves differently from MariaDB somewhere. | Deploy as soon as sign-up works, not at the end. |
| The aircraft feeds refuse requests from Render's servers. | Check on the first deploy. |
| Render's free server sleeps after 15 minutes idle. | Open the link a minute or two before a demo. |

## Done when

- Sign up, log in, refresh the page (still logged in) and log out all work.
- The new account is visible in phpMyAdmin, with a hashed password.
- A normal user is refused `/api/admin/users`; the admin gets the list.
- Live aircraft load through the server, and demo aircraft appear when the feeds are blocked.
- All of the above works at the public Render link.
- `npm run lint` and `npm run build` pass.
- The live-change guide is written, and the phone number example has been tried once.
- `.env` is listed in `.gitignore`.
- `README.md` and `CLAUDE.md` describe the new setup.

## For the team

- Agree to MySQL instead of PostgreSQL.
- Update the tech stack in the requirements document: MySQL for the database, and Render for the whole app (it currently says Vercel for the client).
- Decide who commits which part of this shared work.

## Left to the builder

Exact wording of messages, form styling within the existing design system, input validation details, the npm scripts (including the seed hookup), the Render build command (it has to install both `package.json` files), and the exact `DATABASE_URL` for XAMPP.

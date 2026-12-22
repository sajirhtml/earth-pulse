# Putting Earth Pulse online

Two free accounts: **TiDB Cloud** holds the database, **Render** runs the app. One person on the team does this once. After that, every push to the branch Render watches redeploys the app by itself.

## 1. Database (TiDB Cloud)

1. Sign up at <https://tidbcloud.com> and create a free **Starter** instance. Pick the region closest to you (Singapore from Bangladesh).
2. Open the instance, press **Connect**, and generate a password. Copy the **host**, **user** and **password**.
3. In the **SQL Editor**, run `CREATE DATABASE earth_pulse;`
4. Write down your connection address, filling in the three values:

   ```
   mysql://USER:PASSWORD@HOST:4000/earth_pulse?sslaccept=strict
   ```

   If the password contains special characters, encode them (`@` becomes `%40`, `#` becomes `%23`, `/` becomes `%2F`).

## 2. App (Render)

1. Sign up at <https://render.com> with your GitHub account.
2. **New → Web Service**, choose the `earth-pulse` repository.
3. Fill in:

   | Setting | Value |
   |---|---|
   | Branch | `main` |
   | Region | the same as the database |
   | Build command | `npm ci --include=dev && npm run build && npm ci --prefix server && npm --prefix server run deploy:db` |
   | Start command | `npm --prefix server start` |
   | Instance type | Free |

4. Add these environment variables:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the address from step 1 |
   | `JWT_SECRET` | a new long random text (not the one on your laptop). `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` makes one |
   | `ADMIN_EMAIL` | the email you want to log in as admin with |
   | `ADMIN_PASSWORD` | the admin's first password. Change it in the app after logging in |
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `24` |

5. Press **Create Web Service**. The first build takes a few minutes.

## 3. Check it works

- The Render log shows the migrations being applied, `Admin account ready` (from the second deployment on: `There is already an admin`), and `Earth Pulse server on ...`.
- Your `https://....onrender.com` link opens the globe.
- You can sign up, log out and log in again.
- Live updates work: log in to the same account on two devices and change the password on one of them (**Your account**). The other one logs itself out within a few seconds.
- The wait after too many wrong passwords is for one visitor, not for everybody. On a phone that uses mobile data, type a wrong password for your account 5 times. Then log in on your laptop with the right one. If the laptop has to wait too, the server sees the same address for both: change the `1` in `app.set('trust proxy', 1)` (`server/src/app.js`) to `2`, deploy and try again.

## If the admin's password is lost

Add `ADMIN_RESET` = `true` in Render's environment and deploy. That gives the account in `ADMIN_EMAIL` the password in `ADMIN_PASSWORD`, makes it an admin and logs it out everywhere. Then **remove `ADMIN_RESET`**, or every later deployment resets the password again.

## Before a demo

The free server sleeps after 15 minutes without visitors. Open the link a minute or two early; the first load takes about a minute.

## Changing the database later

Make the change on your laptop with `npx prisma migrate dev`, commit the new folder in `server/prisma/migrations/`, and push. Render applies it during the build. **Never run `prisma migrate dev` against the online database**, because it can erase it.

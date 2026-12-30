# Putting Earth Pulse online

Two free accounts: **TiDB Cloud** holds the database, **Render** runs the app. One person on the team does this once. After that, every push to `main` goes online by itself.

## 1. Database (TiDB Cloud)

1. Sign up at <https://tidbcloud.com> and create a free **Starter** instance: **MySQL compatible**, in **Singapore**, the region `render.yaml` also uses.
2. Open the instance, press **Connect**, then **Generate Password**. The password is shown only once. Copy the **host**, **user** and **password**. The user includes the part before the dot, such as `3pTAoNNegb47Uc8.root`.
3. Write down your connection address, filling in the three values:

   ```
   mysql://USER:PASSWORD@HOST:4000/earth_pulse?sslaccept=strict
   ```

   If the password contains special characters, encode them (`@` becomes `%40`, `#` becomes `%23`, `/` becomes `%2F`). The `earth_pulse` database doesn't have to exist yet: the first deployment creates it.

## 2. App (Render)

`render.yaml` in this repository holds the settings: the free plan, the region, the commands, and a `JWT_SECRET` that Render makes up. You only fill in the three values that are secret.

1. Sign up at <https://render.com> with the GitHub account that owns the repository.
2. Press **New → Blueprint**, then **Connect** next to `earth-pulse`. Give it any name and keep the branch `main`.
3. Fill in the values Render asks for:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the address from step 1 |
   | `ADMIN_EMAIL` | the email you want to log in as admin with |
   | `ADMIN_PASSWORD` | the admin's first password. Change it in the app after logging in |

4. Press **Deploy Blueprint**. The first build takes a few minutes.

To change one of these later, or to add another key, use **Environment** on the service's page. Render only asks for them the first time.

**Without the Blueprint:** press **New → Web Service**, choose the repository, and copy the region, the commands and the environment variables from `render.yaml`. Pick the **Free** instance type. For `JWT_SECRET`, use a new long random text, not the one on your laptop: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` makes one.

## 3. Check it works

- The Render log shows the migrations being applied, `Admin account ready` (from the second deployment on: `There is already an admin`), and `Earth Pulse server on ...`.
- Your `https://....onrender.com` link opens the globe.
- You can sign up, log out and log in again.
- Live updates work: log in to the same account on two devices and change the password on one of them (**Your account**). The other one logs itself out within a few seconds.
- The wait after too many wrong passwords is for one visitor, not for everybody. On a phone that uses mobile data, type a wrong password for your account 5 times. Then log in on your laptop with the right one. The laptop must get in, and a 6th try on the phone must be told to wait. If not, Render has changed how many proxies it puts in front of the app: that number is `app.set('trust proxy', 3)` in `server/src/app.js`.

## If the admin's password is lost

Add `ADMIN_RESET` = `true` in Render's environment and deploy. That gives the account in `ADMIN_EMAIL` the password in `ADMIN_PASSWORD`, makes it an admin and logs it out everywhere. Then **remove `ADMIN_RESET`**, or every later deployment resets the password again.

## Before a demo

The free server sleeps after 15 minutes without visitors. Open the link a minute or two early; the first load takes about a minute.

## Changing the database later

Make the change on your laptop with `npx prisma migrate dev`, commit the new folder in `server/prisma/migrations/`, and push. Render applies it during the build. **Never run `prisma migrate dev` against the online database**, because it can erase it.

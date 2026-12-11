# KisanSetu

Smart agricultural procurement management system. Phase 3 provides JWT authentication, farmer profile editing, and basic Super Admin management for procurement centres, crops, and crop rates on top of the Phase 0 React client and Express API and Phase 1 Mongoose models. Booking and procurement workflows are not implemented.

## Requirements

- Node.js 20 or newer
- MongoDB Community Server 9.0, installed as the Windows service `MongoDB`
- npm

The API listens on `http://127.0.0.1:5000`. The client listens on `http://localhost:5173`.

## Install

From the repository root:

```powershell
npm install --prefix server
npm install --prefix client
```

Copy the environment examples. The checked-in examples contain local defaults only. Real `.env` files stay out of Git.

```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

## One-time MongoDB replica set

The Windows service must run as replica set `rs0` so later booking work can use transactions. Editing `C:\Program Files\MongoDB\Server\9.0\bin\mongod.cfg` and restarting the service needs an elevated PowerShell.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\MY  PC\kisan-setu\server\scripts\enable-replica-set.ps1"
```

The script backs up the config to `mongod.cfg.bak-kisansetu` when that backup is absent, sets `replication.replSetName` to `rs0`, and restarts the `MongoDB` service.

Then initiate the set from the repository root. Running this again is safe when the set is already initialized.

```powershell
npm run replica:init
```

Confirm the service, the database `kisansetu`, and a committed transaction:

```powershell
Get-Service MongoDB
npm run check:db
```

A successful check prints `writablePrimary: true` and `transaction: "committed"`.

MongoDB Compass connection URI:

```text
mongodb://127.0.0.1:27017/?directConnection=true&replicaSet=rs0
```

After the API or `npm run check:db` has run, open the `kisansetu` database. The `app_meta` collection holds one document with `_id` `deployment`. API startup creates the declared model indexes and initializes the default `system_config` records; sample records are not inserted automatically.

To explicitly initialize or verify the default configuration (safe to repeat):

```powershell
npm run config:init
```

Run the model tests against the configured local replica set:

```powershell
npm run test:models
```

The model fields, indexes, references, and data-protection rules are documented in [docs/database.md](docs/database.md) and [docs/ER_Diagram.md](docs/ER_Diagram.md).

More detail is in `docs/mongodb.md`.

## Authentication setup

Add these values to the local `server/.env` file. Do not overwrite your existing database settings or commit this file.

```dotenv
JWT_SECRET=
JWT_EXPIRES_IN=1d
SUPER_ADMIN_NAME=
SUPER_ADMIN_PHONE=
SUPER_ADMIN_EMAIL=
SUPER_ADMIN_PASSWORD=
```

Generate a signing secret locally and put the output in `JWT_SECRET`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Set your own super admin credentials in `server/.env` and create the initial account:

```powershell
npm run seed:admin
```

The seed command only creates a `super_admin` from environment values. It never prints or stores a plain-text password in MongoDB. Public registration always creates a farmer; provision operators and administrators privately.

## Authentication pages and APIs

- `/register` — create a farmer account.
- `/login` — sign in using a phone number or email.
- `/dashboard/farmer`, `/dashboard/operator`, `/dashboard/super-admin` — role-protected dashboards.
- `/status` — the original Phase 0 API/database health page.

Backend routes:

| Method | Path | Access |
| --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public; always creates a farmer |
| `POST` | `/api/v1/auth/login` | Public; all three roles |
| `POST` | `/api/v1/auth/logout` | Authenticated |
| `GET` | `/api/v1/auth/me` | Authenticated |
| `GET` | `/api/v1/farmer/profile` | Farmer |
| `PATCH` | `/api/v1/farmer/profile` | Farmer; profile fields only |
| `GET` | `/api/v1/admin/dashboard` | Super Admin |
| `GET`, `POST` | `/api/v1/admin/centres` | Super Admin |
| `PATCH`, `DELETE` | `/api/v1/admin/centres/:id` | Super Admin; delete deactivates |
| `GET`, `POST` | `/api/v1/admin/crops` | Super Admin |
| `PATCH`, `DELETE` | `/api/v1/admin/crops/:id` | Super Admin; delete deactivates |
| `GET`, `POST` | `/api/v1/admin/crop-rates` | Super Admin |
| `PATCH`, `DELETE` | `/api/v1/admin/crop-rates/:id` | Super Admin; delete deactivates |
| `GET` | `/api/v1/admin/seasons` | Super Admin; active rate season options |

All management APIs verify the JWT and load the current user from MongoDB before checking the `super_admin` role. A role value supplied by the frontend is never used for authorization. Rate records use the existing model's required season, MSP, validity start, and official source fields; only active seasons and crops can be selected. Centres also store their required coordinates and operating hours. These dependencies are visible in the forms.

To explicitly add sample Wheat, Rice, Mustard and a demo 2026–27 season to a local development database:

```powershell
npm run seed:development
```

This command is manual, refuses to run with `NODE_ENV=production`, and is never called at API startup. Super Admins can add and manage further crops and centres in the dashboard.

JWTs are sent as bearer tokens and kept in the browser's local storage. Logout removes the token from that browser; this simple stateless setup does not revoke already-issued tokens before they expire.

The React pages call the Express API through the shared Axios client in `client/src/services/api.js`. Its base URL is `VITE_API_URL` (default `http://localhost:5000`), and a request interceptor attaches the stored bearer token. The API independently checks the authenticated database user and role.

## Start the application

Use two terminals from the repository root. Start MongoDB first if the service is stopped:

```powershell
Start-Service MongoDB
```

Terminal 1, API:

```powershell
npm run dev:server
```

Terminal 2, client:

```powershell
npm run dev:client
```

Open `http://localhost:5173` and create a farmer account or sign in. The original health page remains at `http://localhost:5173/status`.

You can also call the API directly:

```powershell
Invoke-RestMethod http://127.0.0.1:5000/api/v1/health
```

A healthy response has `status: "ok"`, `database.name: "kisansetu"`, `database.replicaSet: "rs0"`, and `database.writablePrimary: true`.

Production-style start of the API, without file watching:

```powershell
npm start --prefix server
```

Client production build:

```powershell
npm run build:client
```

## Layout

```text
client/     React, Vite, Tailwind CSS
server/     Express, Mongoose
docs/       Architecture and locked decisions
```

Phase 0 routes are `GET /` and `GET /api/v1/health`.

## Tests

Run the authentication and admin API integration tests, the Phase 1 model suite, frontend lint, and the production client build:

```powershell
npm run test:auth
npm run test:admin
npm run test:models
npm run lint:client
npm run build:client
```

The auth tests use temporary farmer, operator, and super admin accounts and remove them when finished. To try each role manually:

1. Register a farmer at `/register`.
2. Set `SUPER_ADMIN_*` values and run `npm run seed:admin`, then sign in with those credentials for the Super Admin dashboard.
3. For an operator demo, use a throwaway farmer account and have a trusted local administrator change its `role` to `operator` in MongoDB Compass. Sign out and sign back in to load the updated role. The API has no public operator registration or role-change route.
4. To exercise rate entry in a clean development database, run `npm run seed:development` first to create sample crops and an active demo season. The dashboard has separate Centre, Crop, and Crop Rate navigation modules; each module includes search, add/edit forms, and deactivate confirmations.

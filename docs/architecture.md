# KisanSetu architecture

Phase 0 provides the repository layout, the Vite client shell, the Express API, and a local MongoDB replica set. Phase 1 adds the Mongoose data models and default system configuration. Phase 2 adds farmer registration, JWT login for all roles, farmer profile editing, and role-based dashboards. Booking APIs and procurement workflows are not implemented.

## Layout

```text
kisan-setu/
  client/     Vite, React, Tailwind
  server/     Express, Mongoose
  docs/
```

Backend flow: routes, validators, middleware, controllers, and models. Authentication routes live under `/api/v1/auth`; the farmer profile routes live under `/api/v1/farmer/profile`. Phase 2 does not add booking or procurement endpoints.

## Client

English is the default language. Hindi strings live beside English in `client/src/i18n/messages.js`. The selected language is stored in `localStorage` under `kisansetu.language`. Stored crop and centre records also carry an optional `nameHi` Hindi name; `client/src/utils/localizedNames.js` picks the Hindi or English display name and builds searchable text from both.

The authentication context restores the current session from a bearer token in local storage and redirects each role to its dashboard. Login, farmer registration, and the farmer, operator, and super admin dashboards are present. The original health screen remains available at `/status`. Dashboard statistics are placeholders, not procurement data.

## API

`GET /api/v1/health` returns the UTC time, the configured default timezone, the database name, the replica set name, and whether the node is a writable primary. It does not write business data.

`POST /api/v1/auth/register` always creates a farmer. `POST /api/v1/auth/login` accepts phone/email and password for all three roles. Authenticated requests use a bearer JWT; `/api/v1/auth/me` returns the current user, and `/api/v1/auth/logout` supports clearing the browser session. Farmer-only `GET` and `PATCH /api/v1/farmer/profile` endpoints read and update profile fields. Operators and super admins are provisioned privately; public registration cannot assign those roles.

On startup the API upserts one `app_meta` document with `_id: "deployment"` so Compass can see the `kisansetu` database. It also ensures model indexes and inserts any missing default `SystemConfig` keys. These are infrastructure/configuration records, not farmer or procurement demo data.

The schema, indexes, model references, and data-protection constraints are documented in `docs/database.md`; `docs/ER_Diagram.md` provides the relationship diagram.

## MongoDB

The Windows service `MongoDB` (Server 9.0) listens on `127.0.0.1:27017`. `replSetName` is `rs0`. Transactions are verified by `npm run check:db`, which inserts and deletes a probe document inside `withTransaction`.

Connection string for the API:

```text
mongodb://127.0.0.1:27017/kisansetu?replicaSet=rs0&directConnection=true
```

Compass URI and the replica-set setup steps are in `docs/mongodb.md`.

## Security baseline

Helmet, CORS limited to `CLIENT_ORIGIN`, and a centralized error handler are in place. Passwords are hashed with bcrypt; password hashes are excluded from user queries and API responses. JWT signing uses the `JWT_SECRET` environment value. Logout clears the local token; issued stateless JWTs remain valid until expiry.

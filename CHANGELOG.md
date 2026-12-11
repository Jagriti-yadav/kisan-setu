# Changelog

## 0.4.0 — 2026-12-11

Basic Super Admin management (Phase 3).

### Added

- Super Admin-only dashboard summary API and responsive dashboard navigation.
- Procurement centre, crop, and crop-rate CRUD APIs and management pages with search, validation, status display, and deactivation.
- Rate entry using the existing crop, season, MSP, procurement rate, source, approval, and validity fields; rates display in INR per quintal.
- Optional manual development seed for Wheat, Rice, Mustard, and a demo season. Production startup never inserts sample records.
- Admin API integration tests and root scripts for admin tests, development seed, and client lint.

### Changed

- Procurement centres now store a contact number and crops support a description; existing Phase 1 model contracts are preserved.
- README documents Phase 3 APIs, seed usage, and how to test the management modules.

### Notes

- Admin `DELETE` endpoints deactivate records instead of permanently removing records that may be referenced elsewhere.
- Rate entry requires an existing active procurement season. The existing schema requires MSP and an official source in addition to the procurement rate.
- Booking, token, queue, weighment, payment, notification, and reporting workflows remain out of scope.

## 0.3.0 — 2026-12-11

Phase 2 authentication and role dashboards.

### Added

- Farmer registration, login for all three roles, logout, and authenticated user details.
- Bcrypt password hashing and expiring JWT bearer authentication.
- Authentication and role authorization middleware, with farmer-only profile read/update routes.
- Environment-based initial super admin seed command.
- React authentication context, protected routes, login and farmer registration pages, and role-specific dashboards.
- Farmer profile editing on the farmer dashboard and placeholder dashboard statistics.
- Authentication API integration tests and setup/API documentation.

### Changed

- The existing Phase 0 health page is available at `/status`; `/` now redirects to login or the authenticated role dashboard.
- Added only `bcryptjs` and `jsonwebtoken` as backend dependencies.

### Notes

- Public registration always assigns the farmer role. Operator and super admin accounts must be provisioned privately.
- Logout removes the token from the current browser; the simple stateless JWT is valid until expiry.
- No booking, procurement, payment, refresh-token rotation, email/SMS, or password-recovery workflows were added.

## 0.2.0 — 2026-12-11

Phase 1 database models.

### Added

- Twenty Mongoose models for users, farmer profiles, centres, operator assignments, crops, seasons, rates, slots, bookings, procurement records, payments, notifications, complaints, audit logs, configuration, refresh tokens, and token sequences.
- UTC timestamps, schema validation, unique and lookup indexes, and a partial unique index preventing duplicate active farmer/crop/date bookings.
- Decimal128-backed quantity, weight, rate, and payable fields; MSP and procurement rates remain separate.
- Atomic, session-aware token sequence allocation.
- Idempotent default SystemConfig initialization and `npm run config:init`.
- Model tests for schema validation, database connectivity, uniqueness, concurrency-safe sequences, and configuration initialization.
- Database schema and entity relationship documentation.

### Notes

- Phase 0 API routes and frontend behavior remain unchanged. No authentication or booking APIs and no permanent procurement demo data were added.
- Automatic quality deductions remain disabled; Aadhaar and full bank account numbers are not stored.

## 0.1.0 — 2026-12-11

Phase 0 foundation for local development.

### Added

- React and Vite client with Tailwind CSS, English and Hindi copy, and a foundation screen that calls the API.
- Express API with Helmet, CORS limited to the client origin, and `GET /api/v1/health`.
- Mongoose connection to the local database `kisansetu` on replica set `rs0`.
- Replica-set enable script, `npm run replica:init`, and `npm run check:db`.
- `server/.env.example` and `client/.env.example`.
- Root `.gitignore` so `.env` files, dependencies, build output, and logs stay untracked.
- Installation and startup instructions in `README.md`.

### Changed

- `npm run check:db` drops the empty transaction probe collection after a successful commit, so Compass shows only `app_meta`.

### Notes

- No authentication, users, or procurement data are included.
- Stored timestamps are UTC. The default display timezone is `Asia/Kolkata`.

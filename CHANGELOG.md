# Changelog

## 0.13.0 — 2026-12-16

Bilingual crop and centre names with an improved farmer assistant.

### Added
- Optional `nameHi` Hindi names on `Crop` and `ProcurementCentre`, required when Super Admins manually create records and preserved when updates omit the field.
- Centre CSV/XLSX imports accept an optional `Centre Name (Hindi)` column and remain compatible with English-only files; import previews show both names.
- Idempotent `npm run seed:hindi-names --prefix server` backfill that fills only empty `nameHi` values for known crop codes and centre names/codes.
- Hindi-aware search and display across farmer, operator, and admin screens: dashboards, bookings, queue summaries, recommendations, rates, payments, market prices, and financial overview show the stored Hindi name when हिन्दी is selected and fall back to English.
- Booking search matches centre Hindi names, and queue/recommendation/payment APIs return `nameHi`/`cropNameHi`/`centreNameHi` fields for localized display.
- Expanded Smart Farmer Assistant intent patterns for English, Hindi, and Hinglish questions, including a dedicated pending-payment intent, broader token/queue, booking-status, slot-booking, nearby-centre, and crop-rate phrasing.
- Assistant answers now localize crop and centre names and pick the most relevant active booking for queue and payment questions.

### Notes
- `nameHi` is optional in the schema so existing records remain valid; manual creation requires it while imports and updates may omit it.
- The backfill script only updates empty Hindi names and never overwrites existing values or other fields.

## 0.12.0 — 2026-12-13

### Added
- Super Admin CSV preview/import and record management for actual data.gov.in market-price datasets.
- Farmer Market Price Comparison for five Uttar Pradesh districts with crop/date filters, sorting, source and freshness metadata.
- MarketPrice model with source deduplication key and location/crop/arrival/import date indexes.
- API and integration tests for CSV validation/import, duplicate rows, role access, filtering, empty results and government-rate lookup.

### Notes
- No live external API or sample prices are used. Mandi unit is unverified from accessible dataset documentation; government/mandi price differences are therefore not calculated.
- Imports are additive and retain original Arrival_Date text, normalized arrival date, source and import timestamp.

## 0.11.0 — 2026-12-13

### Added
- Unified farmer procurement journey, weighment, quality assessment, manual/demo payment history, financial overview, and mandi price comparison pages/APIs.
- Mandi price comparison uses uploaded source CSV data, not a live API or demo fallback.
- Reused existing Booking, BookingStatusHistory, WeighmentRecord, QualityAssessment, Payment, CropRate, and ProcurementReceipt relationships.

## 0.10.0 — 2026-12-12

Phase 6B Smart Procurement Centre Recommendation Engine.

### Added

- Farmer-only `POST /api/v1/farmer/recommend-centres`, with active crop, quantity, saved/supplied coordinates, current approved rates, active centres, valid seasons, and future open-slot eligibility.
- Explainable normalized ranking with configurable 30% distance, 30% slot-scoped queue workload, 25% remaining booking-place, and 15% verified crop-availability weights.
- Haversine distance scoring, reasons based on actual centre/slot data, ranked farmer UI, saved and detected location support, and navigation to the existing booking form with centre/crop/quantity preselected.
- Focused recommendation calculation and API tests, including role access, rate/slot eligibility, missing location/queue handling, and queue centre/date/slot scoping.

### Notes

- Existing queue logic, FarmerProfile, ProcurementCentre, CropRate, ProcurementSlot, Booking, and booking workflow are reused; no duplicate models or external AI service were added.
- Slot capacity counts booking places, not quintals; quantity is not compared against capacity because the schema has no quantity limit. Recommendations do not create bookings.

## 0.9.0 — 2026-12-12

Phase 6A smart queue management.

### Added

- Centre/date/slot-scoped queue status for a farmer’s own booking, including position, farmers ahead, current processing token, and estimated waiting time.
- Operator queue summaries for today’s active assigned centres and a Super Admin centre workload overview.
- Historical processing-time averages from status history, with configurable `QUEUE_DEFAULT_PROCESSING_MINUTES` fallback.
- Status-update safeguards that prevent skipping the next arrived farmer or starting a second processing booking in the same slot.
- Queue API tests covering queue order, terminal-status exclusion, historical/default estimates, role access, and centre scoping.

### Notes

- Existing Booking, ProcurementSlot, BookingStatusHistory, and OperatorAssignment models are reused; no schema or database-configuration changes were made.
- Queue information is refreshed on demand. No Socket.IO, paid service, or AI/ML was added.

## 0.8.0 — 2026-12-12

Phase 5 slot booking and token generation.

### Added

- Farmers can list available slots, book active centre/crop/season combinations, receive backend-generated unique tokens, and view their own booking history/details.
- MongoDB transactions reserve slot capacity and create bookings, sequence tokens, and status history atomically; cancellation releases capacity.
- Super Admin booking search/filter/status views and Operator views/status updates scoped to active centre assignments.
- Manual development seeding for upcoming slots at existing active centres, plus booking API integration tests.

### Notes

- Existing Booking, ProcurementSlot, TokenSequence, BookingStatusHistory, and OperatorAssignment models are reused; no schema or database-configuration changes were made.
- No separate slot/assignment management module, weighment, quality assessment, payment, Socket.IO, or notifications were added.

## 0.7.0 — 2026-12-12

Additional procurement seasons for rate entry.

### Added

- The manual development seed now idempotently adds Rabi 2026–27, Kharif 2026, Rabi 2025–26, and Kharif 2025 alongside the existing KisanSetu Demo 2026-27 season.
- Admin API coverage verifies that active seasons are available to the existing crop-rate dropdown and inactive seasons are excluded.

### Notes

- No season CRUD module or API was added. Existing active-season dropdown and add/edit crop-rate flows are reused.

## 0.6.0 — 2026-12-11

Bulk procurement centre import.

### Added

- Super Admin can download a centre CSV template and preview/import CSV or XLSX files from Manage Centres.
- Protected preview and import APIs validate rows against the existing ProcurementCentre schema, report row-level issues, and skip duplicate centre codes without changing existing records.
- Upload limits of 2 MB and 500 non-empty records, plus integration tests for CSV/XLSX imports, validation, duplicate preservation, and authorization.

### Notes

- The template includes the existing model's required operating-hour and coordinate fields. Import inserts records only; it does not edit or delete centres.

## 0.5.0 — 2026-12-11

Farmer module (Phase 4).

### Added

- Farmer dashboard with profile completion, available centre/crop/rate summaries, and honest zero values for unimplemented visits and deliveries.
- Farmer profile editing for name, phone, personal details, and address, with profile completion status and server-side validation.
- User-triggered browser location detection and OpenStreetMap Nominatim reverse geocoding with editable results, failure fallback, and attribution.
- Farmer-only read APIs for active centres, active crops, and current approved rates; responses omit internal fields.
- Responsive farmer navigation, centre search/district filter, crop/rate views, integration/location tests, and setup documentation.

### Notes

- No location coordinates are stored. No sample production rates or bookings are created.
- Booking, slot, token, queue, delivery, weighment, quality assessment, and payment workflows remain out of scope.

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

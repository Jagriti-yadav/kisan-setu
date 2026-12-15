# Database schema

KisanSetu uses Mongoose models in `server/models/` with the existing MongoDB
connection configured for the `kisansetu` database and replica set `rs0`.
`connectDatabase()` creates each model's declared indexes and idempotently
initializes system configuration. No sample farmers, centres, bookings, or
payment records are inserted.

## Models and collections

| Model | Collection | Purpose and key references |
| --- | --- | --- |
| `User` | `users` | User identity, normalized unique phone, optional email, password hash, role and activity state. |
| `FarmerProfile` | `farmer_profiles` | One profile per user; personal, address, agricultural, landholding and masked bank details. |
| `ProcurementCentre` | `procurement_centres` | Unique centre code, English name plus optional `nameHi` Hindi name, address, contact number, GeoJSON coordinates, hours, supported crops and centre settings. |
| `OperatorAssignment` | `operator_assignments` | Operator (`User`) to centre assignment, primary flag and status. |
| `Crop` | `crops` | Unique crop code, English name plus optional `nameHi` Hindi name, category, unit, description and quality parameters. |
| `ProcurementSeason` | `procurement_seasons` | Season date window, jurisdiction and activity state. |
| `CropRate` | `crop_rates` | Crop and season rate, optional centre override, separate MSP and procurement rate, source and approval. |
| `ProcurementSlot` | `procurement_slots` | Centre, crop and season slot date/time, capacity, count and status. |
| `Booking` | `bookings` | Unique booking code/token; farmer, centre, crop, season and slot; quantity, procurement date, procurement status, cancellation details and immutable applicable-rate snapshot. |
| `BookingStatusHistory` | `booking_status_history` | Booking status transitions, actor and change time. |
| `WeighmentRecord` | `weighment_records` | Booking gross, tare and calculated net weights (kg and quintals), unit and operator. |
| `QualityAssessment` | `quality_assessments` | Booking moisture, grade, accepted/rejected quantities, accepted/rejected status, remarks/reasons and operator. |
| `ProcurementReceipt` | `procurement_receipts` | Unique receipt and booking, accepted quantity, applicable rate/source and calculated payable amount. |
| `Payment` | `payments` | Booking amount, status/method, accepted quantity, snapshot rate, gross/deductions/net amounts and manual/demo transaction history. |
| `MarketPrice` | `market_prices` | Imported data.gov.in state, district, market, commodity, variety, grade, raw/normalized arrival date, source prices, source key and import timestamp. |
| `Notification` | `notifications` | User notification content and in-app, email and SMS delivery states. |
| `Complaint` | `complaints` | Unique support ticket, farmer, optional booking, category, status and response. |
| `AuditLog` | `audit_logs` | Actor, action, entity and event metadata. |
| `SystemConfig` | `system_config` | Unique key/value configuration with description. |
| `RefreshToken` | `refresh_tokens` | User-linked token hash, expiry and revocation time. Raw tokens are not stored. |
| `TokenSequence` | `sequences` | Atomic booking-token counter keyed by centre and procurement date. |

All models use `createdAt` and `updatedAt` timestamps unless a specific event
timestamp is also required. Stored timestamps are UTC. Slot and procurement
calendar dates are normalized to UTC midnight; operating times are `HH:mm`
strings, and centres may specify an IANA timezone for local scheduling.

## Indexes and invariants

- `users.phone`, `procurement_centres.centreCode`, and `crops.cropCode` are
  unique. Optional user email is unique when present.
- `market_prices.sourceKey` is unique. It is a SHA-256 key built from the
  normalized source fields, including arrival date and all three source price
  values. A later source row with changed prices is preserved as a distinct
  historical record; imports do not delete existing rows.
- Market price lookup indexes cover commodity/state/district/arrival date,
  district/state/arrival date, state/arrival date, arrival date, and import
  time. `arrivalDateRaw` retains the CSV date text alongside UTC `arrivalDate`.
  CSV price units are not currently verified, so those values are stored
  without a unit and are not compared arithmetically to procurement rates.
- Booking code and token are unique. A partial unique index on
  `(farmer, crop, procurementDate)` applies to active procurement statuses,
  preventing a farmer from holding multiple active bookings for a crop on one
  date. Cancelled bookings do not occupy that key.
- Token counters use an atomic `findOneAndUpdate` with `$inc` and a unique
  `(centre, procurementDateKey)` index. Pass the caller's MongoDB session when
  allocating inside a transaction so a rolled-back booking also rolls back its
  counter increment.
- Payment status is stored only on `Payment`, independently from procurement
  status on `Booking`.
- Weights, quantities, rates and payable amounts use BSON `Decimal128`. Supply
  decimal strings rather than JavaScript floating-point numbers. Payable amount
  is accepted quantity multiplied by the applicable procurement rate; MSP is
  separately retained on `CropRate`.
- Automatic quality deductions are disabled. Quality observations and
  accepted/rejected quantities are stored without applying an automatic
  deduction to the payable amount.
- Aadhaar is not modeled. Farmer profiles store only a masked bank account
  number (last four digits) and bank metadata, never a full account number.

Indexes are declared in each schema and ensured when the existing database
connection starts. For databases that already contain conflicting records,
resolve the duplicates before starting the API so unique indexes can be
created. Phase 3 centre administration requires contact details, coordinates
and operating hours. Crop administration stores the requested description.
Rate administration requires an active `ProcurementSeason`, MSP, official
source and validity start date, matching the existing model.

For local development only, run `npm run seed:development` to add Wheat, Rice,
Mustard and a demo season. The command is explicit, refuses
`NODE_ENV=production`, and is not run during API startup.

## Default system configuration

Initialization is safe to repeat and only inserts missing keys; it does not
overwrite values already configured by an operator:

| Key | Initial value |
| --- | --- |
| `cancellation_window_hours` | `12` |
| `jurisdiction` | `Uttar Pradesh` |
| `default_language` | `en` |
| `supported_languages` | `["en", "hi"]` |
| `walk_in_bookings_enabled` | `false` |
| `quality_deduction_enabled` | `false` |
| `max_active_bookings_per_farmer_per_crop_per_day` | `1` |

Initialize explicitly from the repository root with `npm run config:init`.
Normal API startup also initializes these defaults through the existing
`connectDatabase()` function.

## Verification

The model suite uses the configured local replica set and database. It creates
temporary test records and removes them after completion; the default system
configuration remains:

```powershell
npm run test:models
npm run check:db
```

The suite checks required fields, role and status validation, unique indexes,
duplicate booking prevention, concurrent token allocation, decimal arithmetic,
configuration idempotency, and replica-set/database connectivity.

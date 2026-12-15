# KisanSetu

Smart agricultural procurement management system. Existing features include farmer authentication and profiles, centre/crop/rate management, slot booking and tokens, role-protected booking management, queue estimates and explainable rule-based centre recommendations. Procurement processing supports weighment, quality assessment and manual/demo payment records.

Crops and procurement centres store English `name` plus optional `nameHi` Hindi names. Dashboards show the stored Hindi name when the language selector is set to हिन्दी and fall back to English when no Hindi name exists. New manual centre/crop records require both names; centre CSV/XLSX imports accept a `Centre Name (Hindi)` column while remaining compatible with English-only files. The farmer dashboard also includes a floating assistant for English, Hindi and Hinglish questions about bookings, tokens, queue position, centres, approved crop rates, payments and mandi-price references. It only calls the authenticated KisanSetu APIs and never creates bookings, tokens, queue positions or payment records.

## Market Price Comparison

Super Admins can open **Manage Market Prices** to preview and import the downloaded CSV archive from data.gov.in. Import validates the source headers and each record, reports invalid and duplicate rows, and uses batch insertion. Existing market-price records are not deleted or overwritten. Exact source rows are deduplicated using a hash of the source fields.

The CSV must have these headers (order may vary, names must match exactly):

```text
State,District,Market,Commodity,Variety,Grade,Arrival_Date,Min_x0020_Price,Max_x0020_Price,Modal_x0020_Price
```

Upload supports `.csv` only, with an 8 MB size limit. Dates accept `DD/MM/YYYY` and `YYYY-MM-DD`; the original date string and normalized date are both stored. Prices are stored as source values. The CSV has no unit column and the source documentation could not be verified in this environment, so mandi prices are labelled **unit unverified** and no difference from the government rate is calculated. No external API or sample/demo price source is used.

Farmer **Market Price Comparison** filters to Uttar Pradesh and the five districts Meerut, Muzaffarnagar, Baghpat, Ghaziabad and Hapur. It supports crop, own/nearby district, arrival-date range and modal-price sorting. Rows show arrival and import dates, source, and historical freshness; the page does not claim prices are live. An approved government procurement rate is shown only for the selected crop and an active Uttar Pradesh procurement season. Comparison remains disabled until the mandi unit is documented and verified.

Market price APIs:

| Method | Path | Access |
| --- | --- | --- |
| `GET` | `/api/v1/admin/market-prices/summary` | Super Admin; imported count and latest arrival/import dates |
| `GET` | `/api/v1/admin/market-prices` | Super Admin; filters, sorting and pagination |
| `POST` | `/api/v1/admin/market-prices/import/preview` | Super Admin; raw CSV body, `X-File-Name` header |
| `POST` | `/api/v1/admin/market-prices/import` | Super Admin; raw CSV body, `X-File-Name` header |
| `GET` | `/api/v1/farmer/market-prices?cropId=&district=&arrivalDateFrom=&arrivalDateTo=&includeNearby=&sort=` | Farmer |

No new environment variables are required. The model/index is created by the existing database startup index initialization. Run the module tests with `npm run test:market-prices --prefix server`; run the complete verification commands listed later in this README.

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
powershell -NoProfile -ExecutionPolicy Bypass -File ".\server\scripts\enable-replica-set.ps1"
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

For local development, create the demo Operator and assign it to the existing active Meerut Procurement Centre with:

```powershell
npm run seed:operator --prefix server
```

The idempotent seed creates `operator@kisansetu.demo` with password `Operator@123`. It refuses to run in production; do not use this demo credential outside development.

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
| `PATCH` | `/api/v1/farmer/profile` | Farmer; own name, phone, and profile fields |
| `GET` | `/api/v1/farmer/centres` | Farmer; active centres with public details only |
| `GET` | `/api/v1/farmer/crops` | Farmer; active crops |
| `GET` | `/api/v1/farmer/crop-rates` | Farmer; approved rates overlapping active current or upcoming seasons |
| `POST` | `/api/v1/farmer/recommend-centres` | Farmer; eligible centres ranked for crop, quantity, and coordinates |
| `GET` | `/api/v1/admin/dashboard` | Super Admin |
| `GET`, `POST` | `/api/v1/admin/centres` | Super Admin |
| `PATCH`, `DELETE` | `/api/v1/admin/centres/:id` | Super Admin; delete deactivates |
| `POST` | `/api/v1/admin/centres/import/preview` | Super Admin; validate and preview CSV/XLSX |
| `POST` | `/api/v1/admin/centres/import` | Super Admin; import valid CSV/XLSX rows |
| `GET`, `POST` | `/api/v1/admin/crops` | Super Admin |
| `PATCH`, `DELETE` | `/api/v1/admin/crops/:id` | Super Admin; delete deactivates |
| `GET`, `POST` | `/api/v1/admin/crop-rates` | Super Admin |
| `PATCH`, `DELETE` | `/api/v1/admin/crop-rates/:id` | Super Admin; delete deactivates |
| `GET` | `/api/v1/admin/seasons` | Super Admin; active rate season options |
| `GET` | `/api/v1/bookings/available-slots` | Farmer; date summaries and available, full, or expired slots for centre/crop/season |
| `POST` | `/api/v1/bookings` | Farmer; reserve a slot and generate a token |
| `GET` | `/api/v1/bookings/mine` | Farmer; own bookings only |
| `GET` | `/api/v1/bookings/:id` | Farmer (own), Operator (assigned centre), or Super Admin |
| `GET` | `/api/v1/bookings/:id/queue-status` | Farmer (own), Operator (assigned centre), or Super Admin |
| `GET` | `/api/v1/bookings` | Operator (assigned centres) or Super Admin; search/date/status filters |
| `PATCH` | `/api/v1/bookings/:id/status` | Operator (assigned centre) or Super Admin |
| `GET` | `/api/v1/queue/operator` | Operator; today’s queues for centres with an active assignment |
| `GET` | `/api/v1/queue/admin-overview` | Super Admin; today’s centre workloads |

All management APIs verify the JWT and load the current user from MongoDB before checking the `super_admin` role. A role value supplied by the frontend is never used for authorization. Rate records use the existing model's required season, MSP, validity start, and official source fields; only active seasons and crops can be selected. Centres also store their required coordinates and operating hours. These dependencies are visible in the forms.

### Slot booking and tokens

Farmers use **Book a Slot** to choose an active centre, a crop and active season with an approved rate valid for the selected date, and an available time slot. The date-wise calendar summarizes slot counts and remaining capacity; full and expired slots remain visible but cannot be selected. Availability is refreshed after a successful reservation. Market Price CSV records are reference prices only and are never treated as approved procurement rates. The server validates every reference and quantity, reserves capacity using the slot's configured capacity with a compare-and-update inside a MongoDB transaction, and creates the booking, initial status-history entry, and unique token in that same transaction. Tokens are generated by the existing `TokenSequence` allocator and have the form `KSN-{CENTRECODE}-YYYYMMDD-0001`; client-supplied tokens or prices are ignored.

Farmers can see their own bookings under **My Bookings**. Super Admins can search all bookings and filter by date and status. Operators see and update bookings only for centres with an active `OperatorAssignment`. The simple status labels use the existing booking enum values: Confirmed (`booked`), Arrived (`in_queue`), In Progress (`called`), Completed (`procured`), and Cancelled (`cancelled`). Status changes are sequential and recorded in `BookingStatusHistory`. Cancelling a booking releases its slot capacity.

To initialize demo slots in a development database, run the manual `npm run seed:development` command after creating at least one active centre. It creates slots for active crops supported by each centre and active seasons covering the next 14 days, using each centre's configured slot duration (one hour by default) within its operating hours. It does not create centres or rates and is never run automatically; an active approved rate is still required before farmers can book. The seed uses insert-only upserts, preserves existing slot records, and refuses `NODE_ENV=production`.

A farmer can have only one booking for a given crop and procurement date, even when choosing a different time slot. The database enforces this rule; a conflict now identifies the existing booking rule rather than reporting it as a possible token reuse.

For manual testing:

1. As Super Admin, ensure there is an active centre, crop, season, and approved crop rate. Run `npm run seed:development` to initialize demo slots.
2. Sign in as a Farmer, open **Book a Slot**, choose the centre/crop/season/date/time, enter a positive quantity, review the summary, and confirm. Check the generated token in the confirmation and **My Bookings**.
3. Assign an Operator to a centre using the existing `OperatorAssignment` model (there is no assignment CRUD screen), sign in as that Operator, and open **Centre Bookings**. Verify only assigned-centre bookings are visible and try a valid status change.
4. Sign in as Super Admin and use **Manage Bookings** to search by token, farmer or centre, filter by date/status, and view all bookings.

Relevant checks: `npm run test:bookings --prefix server`, `npm run test:queue --prefix server`, `npm run test:recommendations --prefix server`, the other server test scripts, and `npm test --prefix client`, `npm run build --prefix client`, and `npm run lint --prefix client`.

### Queue tracking

The live queue is scoped to a **procurement centre, date, and slot**. Only bookings marked Arrived (`in_queue`) are waiting; Called, Weighing, and Quality Check bookings count as processing. Confirmed (`booked`) reservations receive a queue position after the operator marks them Arrived. Completed (`procured`), Rejected, and Cancelled bookings are excluded. Queue order is stable by booking creation time, then token. The status API prevents an operator from calling a later waiting farmer first or starting a second processing booking in the same slot.

Before arrival, Confirmed bookings show an estimate of earlier eligible bookings and an estimated service window, not a guaranteed queue position. The page displays: “Estimated queue information may change depending on farmer arrivals, cancellations and processing time.” After the operator marks the farmer Arrived, the queue-status endpoint returns the farmer’s live position, number ahead, and currently processing token without exposing other farmers’ details. Operators see today’s queues only for active assigned centres. The Super Admin overview counts waiting, processing, and completed bookings for each centre’s local date. Farmers and operators can refresh manually; no continuous polling or real-time service is used.

Wait times are estimates, not guarantees. For a centre, the API averages completed processing durations from `called` to `procured` status-history entries in the last 30 days once it has at least three valid samples (durations over 24 hours are ignored). Until then it uses `QUEUE_DEFAULT_PROCESSING_MINUTES` (defaults to 30; set it in `server/.env`). A waiting farmer’s estimate is the remaining estimated time for the current processing token plus the average duration for each earlier waiting farmer. The API reports whether it used historical data or the configured default.

Manual verification:

1. As a Farmer, open one of your booking details. A Confirmed booking shows estimated earlier bookings and a service window without a guaranteed position. After arrival is recorded by the operator, refresh **Queue Status** to see the live position, farmers ahead, the current token, and estimated wait.
2. As an assigned Operator, open **Centre Bookings**. Use the existing booking table to mark an eligible booking Arrived, refresh the queue, then call the highlighted next farmer. Mark the current token completed before calling the following farmer.
3. As Super Admin, open the dashboard’s **Today’s queue overview** and compare centre-level waiting, processing, and completed counts.
4. To test estimates, create at least three completed bookings with `called` and `procured` history at the same centre; otherwise the configured default is used. Operator access requires an active `OperatorAssignment`.

### Smart Centre Recommendation

The farmer-only `POST /api/v1/farmer/recommend-centres` endpoint accepts an active `cropId`, positive numeric `quantity` in quintals, and optional `latitude`/`longitude`. If coordinates are omitted, it uses the signed-in farmer's saved `FarmerProfile.location`; the page also offers browser location detection and manual coordinate entry. If neither source is available, distance ranking is not attempted and the page offers the existing centre listing.

The server filters before ranking: centres must be active, accept the crop in `supportedCrops` when that list is configured, have a currently valid active/approved rate for an active season, and have an open, future slot with positive remaining capacity for the same crop and season. A rate with no centre is treated as applying to all otherwise-eligible centres. Centres without valid coordinates are excluded because their distance score cannot be calculated. The nearest upcoming matching slot is used per centre.

Distances use the Haversine great-circle formula. Each eligible component is min-max normalized to 0–100; equal values receive 100. The weighted score is `distance × 30% + queue workload × 30% + available slot places × 25% + verified crop availability × 15%`. Distance and queue workload favor lower values; available places favor higher values. Crop availability is a verified eligibility condition, not a guess. If queue metrics are missing, the queue component is omitted and the remaining weights are renormalized; the UI identifies the workload and wait estimate as unavailable. Queue bookings are read only for the chosen centre, date, and slot using the Phase 6A queue service; other farmers' names and booking details are never returned. Wait estimates use the service's historical/default processing duration for a hypothetical new arrival; they are indicative, not guarantees.

`ProcurementSlot.capacity` counts booking places, not quintals. The requested quantity is validated as positive but cannot be checked against a per-slot tonnage limit because the current schema has no such field. The page labels this limitation and asks farmers to confirm quantity suitability with the centre. Recommendations never create a booking; **Book at This Centre** only preselects the centre, crop, and quantity in the existing booking form, whose normal validation and farmer confirmation still apply.

Manual verification:

1. As Super Admin, ensure an active crop has a currently approved rate, an active season, an active centre with coordinates, and a future open slot with remaining booking places.
2. As a Farmer, save a location from **My Profile** or enter coordinates on **Smart Centre Recommendation**. Select the crop and a positive quantity, then request recommendations.
3. Confirm centres without matching rates/slots, centres marked inactive, full slots, and unsupported crops are absent. Compare distance, displayed queue for the selected slot, available booking places, score, and reasons.
4. Deny browser location permission and verify the page explains that distance ranking needs coordinates, still permits manual entry, and links to the centre listing.
5. Choose **Book at This Centre**. Confirm the centre, crop, and quantity are preselected; complete the remaining booking choices and confirm manually.

### Bulk import procurement centres

On the Super Admin dashboard, open **Manage Centres**, then choose **Download Sample Template** or **Import Centres**. The downloadable CSV is a header-only template. It contains the centre fields supported by the existing model, including `Centre Name (Hindi)` and the required latitude, longitude, and operating-hours columns. CSV and XLSX files are accepted (maximum 2 MB and 500 non-empty records).

Selecting a file sends it to the protected preview endpoint. The server validates each row against the existing Mongoose schema and checks centre codes both within the file and against MongoDB. Review the row numbers and reasons before choosing **Import**. The import endpoint validates again and inserts only valid, new centre codes. Duplicate codes are skipped; existing centre records are never updated or deleted. The result shows totals for imported, duplicate, invalid, and failed rows.

To test the feature locally, sign in as a Super Admin, open **Manage Centres**, download the template, fill in centre details, and upload the CSV or save it as an `.xlsx` file. Use unique centre codes and valid coordinates in `[longitude, latitude]` order as represented by the separate Longitude and Latitude columns. Preview before importing. Backend integration tests, including CSV, XLSX, duplicate preservation, invalid rows, and role access, run with:

```powershell
npm run test:admin --prefix server
```

The farmer profile API updates the signed-in user's name and phone on `User` and personal/address/location details on that same user's `FarmerProfile`. Location is stored as optional GeoJSON coordinates in `[longitude, latitude]` order. It does not accept role, password, email, or account-status changes. Farmer read APIs return only active centres/crops and rates that are approved, within their effective dates, and linked to an active crop and active season.

Address detection is started only by the farmer pressing **Detect My Location**. The browser Geolocation API obtains coordinates, then one user-triggered reverse-geocoding request is made to OpenStreetMap Nominatim. Only fields returned by the service are filled; coordinates are saved to the farmer's profile when the farmer saves it. The profile page links to OpenStreetMap attribution. This uses the public service for an occasional individual lookup, not autocomplete or bulk geocoding.

To explicitly add sample Wheat, Rice, Mustard and the demo, Rabi 2026–27, Kharif 2026, Rabi 2025–26, and Kharif 2025 seasons to a local development database:

```powershell
npm run seed:development
```

The seed uses insert-only upserts keyed by crop code and season name, so rerunning it adds missing examples without changing existing records or the existing **KisanSetu Demo 2026-27** season. Active seasons are loaded into the existing Manage Crop Rates dropdown when the page opens; the same dropdown is used when editing a rate. This command is manual, refuses to run with `NODE_ENV=production`, and is never called at API startup. Super Admins can add and manage further crops and centres in the dashboard.

To backfill Hindi display names (`nameHi`) for existing crops and procurement centres without changing English names or other fields, run the idempotent migration once from the repository root:

```powershell
npm run seed:hindi-names --prefix server
```

The script only fills empty `nameHi` values, preserves any existing non-empty Hindi name, and prints a per-record summary of updated and skipped rows. It is safe to run again after new centres or crops are added only if their codes/names are added to the script's mapping first.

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
npm run test:farmer
npm run test:models
npm run test:client
npm run lint:client
npm run build:client
```

The auth/admin/farmer tests use temporary records and remove them when finished. To try each role manually:

1. Register a farmer at `/register`.
2. Set `SUPER_ADMIN_*` values and run `npm run seed:admin`, then sign in with those credentials for the Super Admin dashboard.
3. For an operator demo, use a throwaway farmer account and have a trusted local administrator change its `role` to `operator` in MongoDB Compass. Sign out and sign back in to load the updated role. The API has no public operator registration or role-change route.
4. To exercise rate entry in a clean development database, run `npm run seed:development` first to create sample crops and procurement seasons. Open **Manage Crop Rates** and choose a season in the **Procurement season** dropdown when adding or editing a rate. The dashboard has separate Centre, Crop, and Crop Rate navigation modules; each module includes search, add/edit forms, and deactivate confirmations.
5. To try Phase 4, sign in as a Farmer, then use the sidebar for My Profile, Procurement Centres, and Crop Rates. Location lookup requires browser permission and an internet connection to Nominatim; address details can always be entered manually.

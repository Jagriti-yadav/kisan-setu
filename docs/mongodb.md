# Local MongoDB

KisanSetu uses the installed MongoDB Community Server 9.0 service. Phase 0 turns that service into the single-node replica set `rs0` so later booking work can use transactions. Existing database files stay in the service data directory.

## One-time replica set setup

The config file is `C:\Program Files\MongoDB\Server\9.0\bin\mongod.cfg`. Editing it and restarting the service needs Administrator rights.

From an elevated PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\MY  PC\kisan-setu\server\scripts\enable-replica-set.ps1"
```

The script backs up the config to `mongod.cfg.bak-kisansetu` when that backup is absent, sets `replication.replSetName` to `rs0`, and restarts the `MongoDB` service.

Then, from the repository root:

```powershell
npm run replica:init
```

That command runs `replSetInitiate` for member `127.0.0.1:27017` and checks that a transaction can commit. Running it again is safe: an already initialized set is left as it is.

## Verify

```powershell
npm run check:db
```

A successful run prints `writablePrimary: true` and `transaction: "committed"`. The probe document is inserted and deleted inside the transaction, and the empty probe collection is then dropped so Compass only shows `app_meta`.

## Compass

1. Open MongoDB Compass.
2. Add a connection with this URI:

```text
mongodb://127.0.0.1:27017/?directConnection=true&replicaSet=rs0
```

3. Connect.
4. Open the `kisansetu` database.

The database appears after `npm run check:db` or after the API starts, because those commands create the `app_meta` collection. You should see a document with `_id` `deployment`.

If Compass was previously connected to this server as a standalone, edit the saved connection and use the URI above.

## What stays out of this database in Phase 0

No farmers, centres, bookings, payments, or demo procurement rows are inserted.

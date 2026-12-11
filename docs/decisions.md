# Locked decisions

These rules are approved and bind later phases. Phase 0 records them. It does not implement booking, payments, or scheduling.

## Roles

`farmer`, `operator`, and `super_admin`.

Farmers self-register. Operators and super admins are provisioned. The role and user id always come from the verified token.

## Replica set

Local MongoDB runs as the single-node replica set `rs0` on `127.0.0.1:27017`. Booking creation and slot-capacity updates will use a multi-document transaction.

## Atomic token sequence

Token numbers are allocated with an atomic counter inside the same transaction as the booking and the slot increment.

Collection: `sequences`

```text
_id: bookingToken:<centreCode>:<YYYYMMDD>
seq: number
```

The date in the key is the centre-local calendar date. The update is:

```text
findOneAndUpdate({ _id }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" })
```

Token format: `{CENTRE_CODE}-{YYYYMMDD}-{seq}` with a zero-padded sequence. A rolled-back transaction rolls the increment back with it. Concurrent allocations conflict on the counter document and retry. This collection is created in the booking phase, not in Phase 0.

## Separate statuses

Booking and procurement status live on the booking and its status history.

Payment status lives only on the payment record.

Completing procurement creates a pending payment. `Paid` is set only by authorized offline reconciliation. The booking document does not carry a payment status field.

## Time

Every stored instant is a UTC `Date`.

Slot boundaries and the cancellation deadline are calculated in the procurement centre's IANA timezone. If a centre has no timezone, the server uses `DEFAULT_TIMEZONE` from the environment. The initial value is `Asia/Kolkata`. That value is configuration, not a hardcoded Uttar Pradesh rule.

The cancellation window defaults to 12 hours and will be stored in `SystemConfig`.

## Payable amount

MSP and the procurement rate are both stored. The payable amount is accepted quantity multiplied by the approved procurement rate in effect for that crop, centre, and date. Moisture and quality are stored. Automatic quality deductions stay off until official rules are configured.

## Geography

The initial jurisdiction record is Uttar Pradesh. Centre, rate, slot, cancellation, and payment rules stay in data and configuration.

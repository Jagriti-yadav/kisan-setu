# KisanSetu Documentation Changelog

## 2026-12-12 — Procurement slot availability

- Expanded the development seed to create centre-local dates and operating-hour time slots for the next 14 days. Insert-only upserts preserve existing slot capacity and bookings.
- Duplicate-booking conflicts now identify the farmer/crop/date rule separately from generated-token collisions.

## 2026-12-12 — Phase 6B: Smart Procurement Centre Recommendation Engine

- Added a farmer-only centre recommendation API and farmer page. Recommendations require an active crop, positive quantity, current approved rate, active centre/season, a future open slot with remaining booking places, and coordinates for distance calculation.
- Ranking uses Haversine distance and normalized weighted scores: distance 30%, actual queue workload 30%, remaining booking places 25%, and verified crop availability 15%. Missing queue metrics are reported as unavailable and their weight is excluded while the remaining weights are renormalized.
- Queue metrics reuse the Phase 6A service and are scoped to the candidate centre, selected slot, and procurement date; no other farmer's identifying booking data is returned.
- Farmer profile coordinates can be saved as GeoJSON; detected coordinates are persisted only when the farmer saves the profile. Recommendations can also use request coordinates or allow manual coordinate entry.
- The existing booking form receives the recommended centre, crop, and quantity as preselected values; booking validation and explicit farmer confirmation remain unchanged.
- Limit: slot capacity is booking places, not quintals. Requested quantity is validated but cannot be checked against a per-slot quantity limit because none exists in the current schema. No trained ML/AI is used.

## 2026-12-12 — Phase 6A: Smart Queue Management

- Added queue status for a farmer’s own booking, scoped by procurement centre, date, and slot.
- Waiting order uses booking creation time and token as a stable tie-breaker. Only Arrived (`in_queue`) bookings wait; Called, Weighing, and Quality Check count as processing. Completed, Rejected, and Cancelled bookings are excluded.
- Wait estimates use the centre’s last 30 days of `called` to `procured` history when at least three valid samples exist (durations over 24 hours are ignored). Otherwise, `QUEUE_DEFAULT_PROCESSING_MINUTES` is used (default 30). Estimates are indicative, not guaranteed.
- Operators can see today’s queues for centres with an active assignment; Super Admins can see centre-wise workload totals.
- Existing models and database configuration are unchanged. Queue refresh is manual; no real-time service or AI/ML was added.

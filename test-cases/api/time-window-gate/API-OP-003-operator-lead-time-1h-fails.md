# API-OP-003: Window starting in 1 hour fails the lead time check

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4, §6); `Confluence SD1 «03 — API Contract»` — "The `422` body", endpoint 13 (`validate`)

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: `R_BASIC`, certified 30 days ago.
- Aircraft `<aircraft>` of this operator: 800 g (`C0`).

**Steps:**
1. `POST /api/v1/flight-requests`
   - Auth: operator session
   - Body: `{ "pilot_id": "<pilot>", "aircraft_id": "<aircraft>", "zone_code": "DNI-OPN-1", "window_start": "<now + 1 h>", "window_end": "<window_start + 60 min>", "requested_altitude_metres": 50 }`
2. `POST /api/v1/flight-requests/<request>/validate`, where `<request>` is the `id` from step 1
   - Auth: operator session
   - Body: none

**Expected result:**
- Step 1: `201` (openapi), `state` is `DRAFT`.
- Step 2: `422`, `failing_gate: TIME_WINDOW`, `rule_reference: TSD-4 §2.1`, `message` is a non-empty string.

**Rationale:** EP — a typical value of the invalid partition, less than 6 h (SKY-9 AC 1). It catches a check that only works near the boundary. `DNI-OPN-1` is `OPEN`, needs `L1`, allows 120 m and has no curfew, so lead time is the only rule violated.

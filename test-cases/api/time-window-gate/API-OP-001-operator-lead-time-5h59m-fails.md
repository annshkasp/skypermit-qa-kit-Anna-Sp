# API-OP-001: Window starting in 5 h 59 min fails the lead time check

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4, §6); `Confluence SD1 «03 — API Contract»` — "The `422` body", endpoint 13 (`validate`)

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: `R_BASIC`, certified 30 days ago.
- Aircraft `<aircraft>` of this operator: 800 g (`C0`).

**Steps:**
1. `POST /api/v1/flight-requests`
   - Auth: operator session
   - Body: `{ "pilot_id": "<pilot>", "aircraft_id": "<aircraft>", "zone_code": "DNI-OPN-1", "window_start": "<now + 5 h 59 min>", "window_end": "<window_start + 60 min>", "requested_altitude_metres": 50 }`
2. `POST /api/v1/flight-requests/<request>/validate`, where `<request>` is the `id` from step 1
   - Auth: operator session
   - Body: none

**Expected result:**
- Step 1: `201` (openapi), `state` is `DRAFT`.
- Step 2: `422`, `failing_gate: TIME_WINDOW`, `rule_reference: TSD-4 §2.1`, `message` is a non-empty string.

**Rationale:** BV — nearest minute below the 6-hour minimum (SKY-9 AC 1). Exactly 6 h can't be tested over HTTP, because the lead time shrinks while the request travels. `DNI-OPN-1` is `OPEN`, needs `L1`, allows 120 m and has no curfew, so lead time is the only rule violated.

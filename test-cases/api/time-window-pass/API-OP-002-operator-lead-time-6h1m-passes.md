# API-OP-002: Window starting in 6 h 1 min passes the lead time check

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4); `Confluence SD1 «03 — API Contract»` — "Flight requests", endpoint 13 (`validate`)

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: `R_BASIC`, certified 30 days ago.
- Aircraft `<aircraft>` of this operator: 800 g (`C0`), with no other flight requests.

**Steps:**
1. `POST /api/v1/flight-requests`
   - Auth: operator session
   - Body: `{ "pilot_id": "<pilot>", "aircraft_id": "<aircraft>", "zone_code": "DNI-OPN-1", "window_start": "<now + 6 h 1 min>", "window_end": "<window_start + 60 min>", "requested_altitude_metres": 50 }`
2. `POST /api/v1/flight-requests/<request>/validate` within 30 seconds of step 1, where `<request>` is the `id` from step 1
   - Auth: operator session
   - Body: none

**Expected result:**
- Step 1: `201` (openapi), `state` is `DRAFT`.
- Step 2: `200` (openapi), body `{ "ok": true }` (openapi).

**Rationale:** BV — nearest minute that still meets the 6-hour minimum when `validate` arrives. The docs don't say whether `validate` counts from its own call or from creation; within 30 seconds the lead time is above 6 h either way. All other inputs are valid, so a `422` here would point to the lead time check.

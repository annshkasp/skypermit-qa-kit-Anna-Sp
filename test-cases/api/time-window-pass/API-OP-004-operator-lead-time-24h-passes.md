# API-OP-004: Window starting in 24 hours passes the lead time check

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4); `Confluence SD1 «03 — API Contract»` — "Flight requests", endpoint 13 (`validate`)

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: `R_BASIC`, certified 30 days ago.
- Aircraft `<aircraft>` of this operator: 800 g (`C0`), with no other flight requests.

**Steps:**
1. `POST /api/v1/flight-requests`
   - Auth: operator session
   - Body: `{ "pilot_id": "<pilot>", "aircraft_id": "<aircraft>", "zone_code": "DNI-OPN-1", "window_start": "<now + 24 h>", "window_end": "<window_start + 60 min>", "requested_altitude_metres": 50 }`
2. `POST /api/v1/flight-requests/<request>/validate`, where `<request>` is the `id` from step 1
   - Auth: operator session
   - Body: none

**Expected result:**
- Step 1: `201` (openapi), `state` is `DRAFT`.
- Step 2: `200` (openapi), body `{ "ok": true }` (openapi).

**Rationale:** EP — a typical value of the valid partition, far from both the 6-hour minimum and the 60-day maximum (`TSD-4 §2.2`). All other inputs are valid, so every gate passes.

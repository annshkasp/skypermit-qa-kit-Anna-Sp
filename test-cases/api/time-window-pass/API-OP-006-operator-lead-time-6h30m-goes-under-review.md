# API-OP-006: Window starting in 6 h 30 min passes the gates and goes UNDER_REVIEW

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4, §6); `Confluence SD1 «02 — Request Lifecycle»` — transition table, "States"; `Confluence SD1 «03 — API Contract»` — "Flight requests", "Error semantics"

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: `R_BASIC`, certified 30 days ago.
- Aircraft `<aircraft>` of this operator: 800 g (`C0`), with no other flight requests.

**Steps:**
1. `POST /api/v1/flight-requests`
   - Auth: operator session
   - Body: `{ "pilot_id": "<pilot>", "aircraft_id": "<aircraft>", "zone_code": "DNI-OPN-1", "window_start": "<now + 6 h 30 min>", "window_end": "<window_start + 60 min>", "requested_altitude_metres": 50 }`
2. `POST /api/v1/flight-requests/<request>/validate`, where `<request>` is the `id` from step 1
   - Auth: operator session
   - Body: none
3. `GET /api/v1/flight-requests/<request>`
   - Auth: operator session
4. `POST /api/v1/flight-requests/<request>/submit`
   - Auth: operator session
   - Body: none
5. `GET /api/v1/flight-requests/<request>`
   - Auth: operator session
6. `POST /api/v1/flight-requests/<request>/submit`
   - Auth: operator session
   - Body: none
7. `GET /api/v1/flight-requests/<request>`
   - Auth: operator session

**Expected result:**
- Step 1: `201` (openapi), `state` is `DRAFT`.
- Step 2: `200` (openapi), body `{ "ok": true }` (openapi).
- Step 3: `200` (openapi), `state` is still `DRAFT`.
- Step 4: `200` (openapi), `state` is `UNDER_REVIEW`.
- Step 5: `200` (openapi), `state` is `UNDER_REVIEW`.
- Step 6: `409`.
- Step 7: `200` (openapi), `state` is still `UNDER_REVIEW`.

**Rationale:** ST — covers `DRAFT → submit → UNDER_REVIEW` and the illegal re-submit that page 02 names as an example, with the value from SKY-9 AC 5. The spare 30 minutes keep the chain independent of timing. The request stays `UNDER_REVIEW`, so this aircraft is not reused by another case.

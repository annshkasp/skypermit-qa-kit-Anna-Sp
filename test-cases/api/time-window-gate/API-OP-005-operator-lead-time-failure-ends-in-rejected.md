# API-OP-005: Short lead time keeps DRAFT on validate and ends in REJECTED on submit

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4, §6); `Confluence SD1 «02 — Request Lifecycle»` — transition table, "States"; `Confluence SD1 «03 — API Contract»` — "Flight requests", "Error semantics"

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: `R_BASIC`, certified 30 days ago.
- Aircraft `<aircraft>` of this operator: 800 g (`C0`).

**Steps:**
1. `POST /api/v1/flight-requests`
   - Auth: operator session
   - Body: `{ "pilot_id": "<pilot>", "aircraft_id": "<aircraft>", "zone_code": "DNI-OPN-1", "window_start": "<now + 3 h>", "window_end": "<window_start + 60 min>", "requested_altitude_metres": 50 }`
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
- Step 2: `422`, `failing_gate: TIME_WINDOW`, `rule_reference: TSD-4 §2.1`, `message` is a non-empty string.
- Step 3: `200` (openapi), `state` is still `DRAFT`.
- Step 4: `422`, `failing_gate: TIME_WINDOW`, `rule_reference: TSD-4 §2.1`, `message` is a non-empty string equal to the one in step 2 (SKY-9 AC 2).
- Step 5: `200` (openapi), `state` is `REJECTED`, `failing_gate: TIME_WINDOW`, `rejection_reason` is a non-empty string.
- Step 6: `409`.
- Step 7: `200` (openapi), `state` is still `REJECTED`.

**Rationale:** ST — covers `DRAFT → submit → REJECTED` and the illegal `submit` from the terminal state, and shows that `validate` changes nothing (SKY-9 AC 1–4). The value is far from the boundary, so the chain doesn't depend on timing. `DNI-OPN-1` is `OPEN`, needs `L1`, allows 120 m and has no curfew, so lead time is the only rule violated.

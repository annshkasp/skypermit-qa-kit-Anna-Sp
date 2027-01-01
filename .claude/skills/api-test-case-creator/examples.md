# Worked examples

Four cases for one rule, minimum lead time (`TSD-4 §2.1`): both boundary sides,
an equivalence partition and a chain. The IDs are illustrative: take real ones
from `test-cases/api/`.

## BV, failing side

```markdown
# API-OP-001: Window starting in 5 h 59 min fails the lead time check

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4, §6); `Confluence SD1 «03 — API Contract»` — "The `422` body"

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

**Rationale:** BV — first value below the 6-hour minimum. Exactly 6 h can't be tested over HTTP, because the lead time shrinks while the request travels. All other inputs are valid, so lead time is the only rule violated.
```

## BV, passing side

```markdown
# API-OP-002: Window starting in 6 h 1 min passes the lead time check

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4); `Confluence SD1 «03 — API Contract»` — "Flight requests", endpoint 13

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: `R_BASIC`, certified 30 days ago.
- Aircraft `<aircraft>` of this operator: 800 g (`C0`), with no other requests.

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

**Rationale:** BV — nearest value that still meets the 6-hour minimum when the request arrives. The spare minute covers the delay between the two requests.
```

## EP, invalid partition

```markdown
# API-OP-003: Window starting in 1 hour fails the lead time check

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4, §6); `Confluence SD1 «03 — API Contract»` — "The `422` body"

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

**Rationale:** EP — a typical value of the invalid partition (0 to 6 h). It catches a check that only works near the boundary.
```

## ST, a chain

```markdown
# API-OP-004: Lead time failure leaves DRAFT on validate and ends in REJECTED on submit

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `TSD-4 §2.1` (§1.4, §6); `Confluence SD1 «02 — Request Lifecycle»` — transition table; `Confluence SD1 «03 — API Contract»` — "Flight requests", "Error semantics"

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
- Step 4: `422`, `failing_gate: TIME_WINDOW`, `rule_reference: TSD-4 §2.1`, `message` is a non-empty string.
- Step 5: `200` (openapi), `state` is `REJECTED`, `failing_gate: TIME_WINDOW`, `rejection_reason` is a non-empty string.
- Step 6: `409`.
- Step 7: `200` (openapi), `state` is still `REJECTED`.

**Rationale:** ST — covers `DRAFT → submit → REJECTED` and the illegal `submit` from a terminal state, and shows that `validate` changes nothing. The value is far from the boundary, so the chain doesn't depend on timing.
```

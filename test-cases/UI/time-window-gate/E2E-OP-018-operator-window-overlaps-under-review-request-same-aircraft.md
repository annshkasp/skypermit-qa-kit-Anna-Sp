# E2E-OP-018: Window overlapping an UNDER_REVIEW request for the same aircraft fails the TIME_WINDOW gate

**Doc ref:** `skypermit/docs/06-business-rules.md` — `TSD-4 §5` (§1.4 "No overlap", §6); gate order and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT`, `UNDER_REVIEW` and the `DRAFT`→submit transition per `skypermit/docs/02-state-machine.md` ("States", transition table, "Aircraft schedule overlap"); picker/validate behaviour per `skypermit/docs/04-frontend-spec.md` ("Check before submitting"); no open question in `skypermit/docs/05-open-questions.md` affects this case

**Role(s):** Operator

**Preconditions:**
- Logged-in operator (registration gives `L1`) with pilot `Overlap Probe <run-id>` registered with rating `R_BASIC` and `certified_on` three months before the chosen `window_start`. `R_BASIC` covers `OPEN` zones and the certification is current (18 months, checked against `window_start`, `OH-1 §2.3`), so `PILOT` passes.
- One aircraft `Overlap Probe UAV <run-id>` with `mtom_grams` 2000 (band `C1`: above 900 g, up to 3,500 g inclusive; far from both boundaries). It is used by both requests below.
- Zone `DNI-OPN-1` (`OPEN`, ceiling 120 m, `permitted_bands` `C0`–`C3`, no curfew, required level `L1`, active). `C1` is permitted, so `AIRCRAFT` passes. Altitude 50 m is within the ceiling, the operator's `L1` meets the required `L1` and the zone is active, so `ZONE` passes.
- Existing request A for that same aircraft, zone and pilot: window `<D>` 12:00 to 13:00, altitude 50 m, where `<D>` is 7 days from now, in the browser's local timezone. It was created as an operator request (`DRAFT`) and submitted by this operator; its gates passed, so per `02` it moved to `UNDER_REVIEW`. It stays `UNDER_REVIEW` (no reviewer acts), so it counts for the overlap check.
- New request B (the one under test) uses the same aircraft, zone and pilot with window `<D>` 12:30 to 13:30, altitude 50 m. B overlaps A for 30 minutes (12:30 to 13:00), which is a real overlap, not a boundary touch. All other `TIME_WINDOW` conditions hold: duration 60 minutes (15–240), more than 6 hours of lead time, less than 60 days of advance booking, and no curfew since `DNI-OPN-1` has none. The overlap is therefore the only failing condition. Request A is the only other request for this aircraft in `APPROVED` or `UNDER_REVIEW`.
- `datetime-local` inputs use the browser's timezone; both windows are entered in that same timezone, so the 30 minute overlap holds after conversion to UTC.

**Steps:**
1. Click `operator-nav-new-request` and create request B: select `DNI-OPN-1` in `flight-request-zone-select`, the pilot in `flight-request-pilot-select`, the aircraft in `flight-request-aircraft-select`; fill `flight-request-window-start-input` with `<D>` 12:30, `flight-request-window-end-input` with `<D>` 13:30, `flight-request-altitude-input` with `50`.
2. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
3. Click `flight-request-validate-button` ("Check before submitting").
4. Click `operator-nav-requests`, then select `UNDER_REVIEW` in `flight-request-list-state-filter` and find request A's `flight-request-list-row-<id>`.

**Expected result:**
- After step 3, `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT` and `flight-request-gate-result-ZONE` have `data-gate-status="PASS"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="FAIL"`.
- Underlying validate result: failing gate `TIME_WINDOW`, `rule_reference` `TSD-4 §5` (overlaps another request for the same aircraft).
- `flight-request-detail-state` of request B still shows `DRAFT`, because validate never changes state.
- After step 4, request A's `flight-request-list-row-<id>` is present under the `UNDER_REVIEW` filter, so A is unchanged and still `UNDER_REVIEW`.

**Rationale:** `TIME_WINDOW` gate condition "Overlaps another request" (`TSD-4 §5`), isolated as the only failure: the three earlier gates and the other `TIME_WINDOW` conditions are set up to pass. `UNDER_REVIEW` is one of the two states that count for the overlap check. Using validate leaves B in `DRAFT` and checks that the conflicting request is not disturbed.

**Not asserted:** the message text on the `TIME_WINDOW` card, and whether the card displays the `rule_reference` as text (`04` promises only a per-gate pass/fail result for "Check before submitting"). Boundary-touching windows, ignored states (`DRAFT`, `REJECTED`, `CANCELLED`, `COMPLETED`) and an `APPROVED` conflicting request are separate cases. The validate-passes/submit-fails race (another request approved in between) is not covered here.

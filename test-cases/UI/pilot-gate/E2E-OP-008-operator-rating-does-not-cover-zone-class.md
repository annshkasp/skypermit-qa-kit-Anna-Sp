# E2E-OP-008: Basic-rated pilot requesting a CONTROLLED zone fails the PILOT gate on rating

**Doc ref:** `skypermit/docs/06-business-rules.md` — `OH-1 §2.1` (§1.1, §4, §6); picker behaviour per `skypermit/docs/04-frontend-spec.md` ("The form does not pre-filter"); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator whose `authorisation_level` is `L2` (registration always starts at `L1`; raising it is an out-of-band admin action per `04`). `L2` meets `KBP-CTR-3`'s required level, so the `ZONE` gate's authorisation check (`OH-1 §4`) would pass.
- Pilot `Rating Probe <run-id>` registered with rating `R_BASIC` and `certified_on` three months before the chosen `window_start`. Certification is current (18 months from `certified_on`, checked against `window_start`, `OH-1 §2.3`), so the rating rule is the only `PILOT` condition that fails.
- Aircraft with `mtom_grams` 2000 (band `C1`, permitted in `KBP-CTR-3`'s `C0`–`C2`), so the `AIRCRAFT` gate would pass.
- Zone `KBP-CTR-3` (`CONTROLLED`, ceiling 120 m, curfew 23:00–05:00), which `R_BASIC` does not cover (`R_BASIC` → `OPEN` only).
- Window values: `window_start` 7 days from now at 12:00, `window_end` the same day at 13:00. This gives a 60 minute duration, more than 6 hours of lead time, less than 60 days of advance booking, and no curfew overlap. The aircraft has no other `APPROVED` or `UNDER_REVIEW` request, so the `TIME_WINDOW` gate would pass. Altitude 100 m is within the 120 m ceiling, so `ZONE` would pass.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `KBP-CTR-3` in `flight-request-zone-select`. Confirm the zone is selectable.
3. Select `Rating Probe <run-id>` (`R_BASIC`) in `flight-request-pilot-select`. Confirm the pilot is selectable even though the rating does not cover the zone.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- Steps 2 and 3 succeed: the pickers do not pre-filter the invalid pilot and zone combination.
- `flight-request-gate-result-PILOT` has `data-gate-status="FAIL"`.
- `flight-request-gate-result-AIRCRAFT`, `flight-request-gate-result-ZONE` and `flight-request-gate-result-TIME_WINDOW` have `data-gate-status="NOT_EVALUATED"`, since gates stop at the first failure.
- Underlying result: failing gate is `PILOT`, citing `OH-1 §2.1` (rating does not cover zone class). `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `PILOT` gate condition "Rating covers the zone's class" (`OH-1 §2.1`), isolated from the currency condition (`OH-1 §2.3`) and from the later gates, which are all set up to pass. It also exercises the no-pre-filter contract: the rating mismatch must surface at validate time, not at selection time.

**Not asserted:** the exact message text on the `PILOT` card, and whether the card displays the `rule_reference` as text. `04` promises only a per-gate pass/fail result for "Check before submitting".

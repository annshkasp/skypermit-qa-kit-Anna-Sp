# E2E-OP-012: L1 operator requesting an L2 zone fails the ZONE gate on authorisation level

**Doc ref:** `skypermit/docs/06-business-rules.md` — `OH-1 §4` (§1.3, §4, §6); gate assignment per `skypermit/docs/07-clarifications.md` item 4 and `skypermit/docs/05-open-questions.md` row 3; picker behaviour per `skypermit/docs/04-frontend-spec.md` ("The form does not pre-filter"); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Freshly registered, logged-in operator with `status` `ACTIVE` and `authorisation_level` `L1` (registration always starts at `L1`; raising it is an out-of-band admin action per `04`). Zone `KBP-CTR-3` requires `L2`, and `L1` < `L2`, so the operator authorisation condition of the `ZONE` gate (`OH-1 §4`) fails.
- Pilot `Level Probe <run-id>` registered with rating `R_ADVANCED` and `certified_on` three months before the chosen `window_start`. `R_ADVANCED` covers `CONTROLLED` (`OH-1 §2.1`) and certification is current (18 months from `certified_on`, checked against `window_start`, `OH-1 §2.3`), so the `PILOT` gate would pass.
- Aircraft with `mtom_grams` 2000 (band `C1`, clear of the 900 g and 3,500 g boundaries, `06 §3`), which is within `KBP-CTR-3`'s `permitted_bands` `C0`–`C2`, so the `AIRCRAFT` gate would pass.
- Zone `KBP-CTR-3` (`CONTROLLED`, ceiling 120 m, `required_authorisation_level` `L2`, curfew 23:00–05:00, active). Altitude 100 m is within the 120 m ceiling (`ZC-2026.1 §2`) and the zone is active, so the authorisation level is the only `ZONE` condition that fails.
- Window values: `window_start` 7 days from now at 12:00, `window_end` the same day at 13:00. This gives a 60 minute duration, more than 6 hours of lead time, less than 60 days of advance booking, and no curfew overlap. The aircraft has no other `APPROVED` or `UNDER_REVIEW` request, so `TIME_WINDOW` would pass if it were reached.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `KBP-CTR-3` in `flight-request-zone-select`. Confirm the zone is selectable although the operator's level is too low.
3. Select `Level Probe <run-id>` in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- Step 2 succeeds: the zone picker does not pre-filter by operator level.
- `flight-request-gate-result-PILOT` and `flight-request-gate-result-AIRCRAFT` have `data-gate-status="PASS"`.
- `flight-request-gate-result-ZONE` has `data-gate-status="FAIL"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="NOT_EVALUATED"`, since gates stop at the first failure.
- Underlying result: failing gate `ZONE`, `rule_reference` `OH-1 §4` (operator authorisation level too low).
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `ZONE` gate condition "Operator authorisation level too low" (`OH-1 §4`), isolated from the altitude and zone-active conditions and from the earlier and later gates, which are all set up to pass. It also exercises the no-pre-filter contract: the level mismatch must surface at validate time, not at selection time.

**Not asserted:** the exact message text on the `ZONE` card, and whether the card displays the `rule_reference` as text. `04` promises only a per-gate pass/fail result for "Check before submitting". Behaviour for a suspended operator (`05` row 4, open) is also not covered.

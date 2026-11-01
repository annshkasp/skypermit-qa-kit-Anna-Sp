# E2E-OP-011: Requested altitude above the zone ceiling fails the ZONE gate

**Doc ref:** `skypermit/docs/06-business-rules.md` — `ZC-2026.1 §2` (§1.3, §4, §6; shared with the `AIRCRAFT` weight-band rule, `failing_gate` `ZONE` disambiguates; gate assignment confirmed in `skypermit/docs/07-clarifications.md` item 4); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator at the default `authorisation_level` `L1` (registration always starts at `L1`). Zone `KHR-OPN-4` requires `L1`, so the `ZONE` gate's authorisation check (`OH-1 §4`) would pass.
- Zone `KHR-OPN-4` (`OPEN`, ceiling 120 m, permitted bands `C0`–`C3`, no curfew, active), as in `06 §4` and the seeded zone catalogue. A zone that is active means the zone-active condition (`ZC-2026.1 §4`) would pass.
- Pilot `Ceiling Probe <run-id>` registered with rating `R_BASIC` and `certified_on` three months before the chosen `window_start`. `R_BASIC` covers `OPEN` zones (`OH-1 §2.1`) and the certification is current at `window_start` (18 months, `OH-1 §2.3`), so `PILOT` passes.
- Aircraft with `mtom_grams` 2000 (band `C1`, well inside the 900–3,500 g range and in `KHR-OPN-4`'s `C0`–`C3`), so `AIRCRAFT` passes.
- Window values: `window_start` 7 days from now at 12:00, `window_end` the same day at 13:00. This gives a 60 minute duration, more than 6 hours of lead time, less than 60 days of advance booking and no curfew (the zone has none). The aircraft has no other `APPROVED` or `UNDER_REVIEW` request. `TIME_WINDOW` would therefore pass if it were evaluated.
- Altitude 200 m: 80 m above the 120 m ceiling. The altitude input only has `min=1` and the create endpoint only requires a positive integer, so 200 is accepted at creation time and reaches validate.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `KHR-OPN-4` in `flight-request-zone-select`.
3. Select `Ceiling Probe <run-id>` in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `200`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- `flight-request-gate-result-PILOT` and `flight-request-gate-result-AIRCRAFT` have `data-gate-status="PASS"`.
- `flight-request-gate-result-ZONE` has `data-gate-status="FAIL"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="NOT_EVALUATED"`, since gates stop at the first failure.
- Underlying validate result: failing gate `ZONE`, `rule_reference` `ZC-2026.1 §2` (altitude exceeds ceiling). The same citation also belongs to the `AIRCRAFT` weight-band rule, so it is the failing gate that identifies the rule here.
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `ZONE` gate condition "Altitude within ceiling" (`ZC-2026.1 §2`, `06 §1.3`), isolated from the other `ZONE` conditions (authorisation level, zone active) and from the earlier and later gates, which are all set up to pass. The altitude is clearly above the ceiling, not on the boundary.

**Not asserted:** the exact message text on the `ZONE` card, and whether the card displays the `rule_reference` as text. `04` promises only a per-gate pass/fail result for "Check before submitting".

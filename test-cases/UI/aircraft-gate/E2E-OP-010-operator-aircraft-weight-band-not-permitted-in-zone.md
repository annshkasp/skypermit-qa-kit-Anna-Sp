# E2E-OP-010: C3 aircraft requesting a C0–C2 zone fails the AIRCRAFT gate on weight band

**Doc ref:** `skypermit/docs/06-business-rules.md` — `ZC-2026.1 §2` (§1.2, §3, §4, §6); gate assignment per `skypermit/docs/07-clarifications.md` item 1 (the check fails `AIRCRAFT`, not `ZONE`); picker behaviour per `skypermit/docs/04-frontend-spec.md` ("The form does not pre-filter"); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator whose `authorisation_level` is `L2` (registration always starts at `L1`; raising it is an out-of-band admin action per `04`). `L2` meets `KBP-CTR-3`'s required level, so the `ZONE` gate's authorisation check (`OH-1 §4`) would pass.
- Pilot `Band Probe <run-id>` registered with rating `R_ADVANCED` and `certified_on` three months before the chosen `window_start`. `R_ADVANCED` covers `CONTROLLED` zones (`OH-1 §2.1`) and the certification is current (18 months from `certified_on`, checked against `window_start`, `OH-1 §2.3`), so `PILOT` passes.
- Aircraft with `mtom_grams` 20000 (band `C3`: above 12,000 g, up to 30,000 g inclusive). It is well inside `C3` and below the 30,000 g registration ceiling (`OH-1 §3`), so it can be registered.
- Zone `KBP-CTR-3` (`CONTROLLED`, ceiling 120 m, `permitted_bands` `C0`–`C2`, curfew 23:00–05:00). `C3` is not in its `permitted_bands`, which is the only failing condition.
- Window values: `window_start` 7 days from now at 12:00, `window_end` the same day at 13:00. This gives a 60 minute duration, more than 6 hours of lead time, less than 60 days of advance booking, and no curfew overlap. The aircraft has no other `APPROVED` or `UNDER_REVIEW` request, so `TIME_WINDOW` would pass. Altitude 100 m is within the 120 m ceiling, so the `ZONE` altitude check would pass. These are not evaluated here because `AIRCRAFT` fails first.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `KBP-CTR-3` in `flight-request-zone-select`. Confirm the zone is selectable.
3. Select `Band Probe <run-id>` (`R_ADVANCED`) in `flight-request-pilot-select`.
4. Select the 20000 g aircraft in `flight-request-aircraft-select`. Confirm it is selectable even though its band is not permitted in the zone.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- Steps 2 and 4 succeed: the pickers do not pre-filter the invalid aircraft and zone combination.
- `flight-request-gate-result-PILOT` has `data-gate-status="PASS"`.
- `flight-request-gate-result-AIRCRAFT` has `data-gate-status="FAIL"`.
- `flight-request-gate-result-ZONE` and `flight-request-gate-result-TIME_WINDOW` have `data-gate-status="NOT_EVALUATED"`, since gates stop at the first failure.
- Underlying validate result: failing gate is `AIRCRAFT`, citing `ZC-2026.1 §2` (weight band not permitted; per `07 §1` this fails `AIRCRAFT`, not `ZONE`).
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `AIRCRAFT` gate condition "Weight band permitted" (`ZC-2026.1 §2`), isolated from the earlier `PILOT` gate and the later gates, which are all set up to pass. It also guards the `07 §1` reassignment: the same `rule_reference` is shared with the `ZONE` altitude rule, so `AIRCRAFT` being the failing gate is what identifies this rule.

**Not asserted:** the exact message text on the `AIRCRAFT` card, and whether the card displays the `rule_reference` as text. `04` promises only a per-gate pass/fail result for "Check before submitting".

# E2E-OP-013: Window starting about 2 hours from now fails the TIME_WINDOW gate on lead time

**Doc ref:** `skypermit/docs/06-business-rules.md` — `TSD-4 §2.1` (§1.1–§1.4, §3, §4, §6); gate order and stop-at-first-failure, validate never changes state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States"); UTC storage per `skypermit/docs/01-data-model.md` ("Time handling"); picker behaviour per `skypermit/docs/04-frontend-spec.md`

**Role(s):** Operator

**Preconditions:**
- Logged-in operator at the `L1` level that registration gives (no out-of-band step). `L1` meets `DNI-OPN-1`'s required level `L1` (`OH-1 §4`), and the zone is active, so the `ZONE` gate's authorisation and active checks pass.
- Pilot `Lead Time Probe <run-id>` registered with rating `R_BASIC` and `certified_on` three months before the chosen `window_start`. `R_BASIC` covers `OPEN` zones (`OH-1 §2.1`) and the certification is current (18 months from `certified_on`, checked against `window_start`, `OH-1 §2.3`), so `PILOT` passes.
- Aircraft with `mtom_grams` 2000 (band `C1`, 900 g < 2000 g <= 3,500 g, well clear of both boundaries). `DNI-OPN-1` permits `C0`–`C3`, so `AIRCRAFT` passes.
- Zone `DNI-OPN-1` (`OPEN`, ceiling 120 m, no curfew, active). Altitude 100 m is within the ceiling, so the `ZONE` altitude check passes.
- Window values, in the browser's local timezone (the `datetime-local` inputs convert to UTC on create): `window_start` = the local time 2 hours after the moment the form is filled in, `window_end` = `window_start` plus 60 minutes. Example: if the local time is 2026-11-01 10:20, enter start `2026-11-01 12:20` and end `2026-11-01 13:20`. The window is still in the future when validate is clicked, and the lead time is about 2 hours, clearly under the 6 hour minimum (`TSD-4 §2.1`). This is the only failing condition.
- Every other `TIME_WINDOW` condition holds: lead time is far below 60 days (`TSD-4 §2.2`), duration 60 minutes is within 15–240 (`TSD-4 §3`), `DNI-OPN-1` has no curfew, and the aircraft has no `APPROVED` or `UNDER_REVIEW` request, so there is no overlap (`TSD-4 §5`).

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `DNI-OPN-1` in `flight-request-zone-select`.
3. Select `Lead Time Probe <run-id>` in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting") straight away, so that the window is still about 2 hours ahead.

**Expected result:**
- `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT` and `flight-request-gate-result-ZONE` have `data-gate-status="PASS"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="FAIL"`.
- Underlying validate result: failing gate is `TIME_WINDOW`, citing `TSD-4 §2.1` (lead time under 6 hours).
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `TIME_WINDOW` gate condition "Minimum lead time" (`TSD-4 §2.1`), isolated by making `PILOT`, `AIRCRAFT` and `ZONE` pass and every other `TIME_WINDOW` condition hold. `TIME_WINDOW` is the last gate, so this also shows the earlier three gates are reported as passed when the final one fails.

**Not asserted:** the exact message text on the `TIME_WINDOW` card, and whether the card displays the `rule_reference` as text. `04` promises only a per-gate pass/fail result for "Check before submitting". The docs also do not define what "submission time" means for `validate`: `06 §1.4` says "between submission and `window_start`" and `03` is silent. The reference instant is not asserted here; the lead time of about 2 hours is under 6 hours whether measured from the validate click or from request creation a few minutes earlier.

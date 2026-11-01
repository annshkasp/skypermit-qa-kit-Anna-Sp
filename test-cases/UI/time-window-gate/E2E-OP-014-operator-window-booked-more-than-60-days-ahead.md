# E2E-OP-014: Window booked more than 60 days in advance fails the TIME_WINDOW gate

**Doc ref:** `skypermit/docs/06-business-rules.md` — `TSD-4 §2.2` (§1.4, §6); gate order and `PILOT`/`ZONE` conditions per `skypermit/docs/06-business-rules.md` (§1.1, §1.3, §3, §4); `07` overrides `06` and does not change this rule (`skypermit/docs/07-clarifications.md`, `skypermit/docs/05-open-questions.md`: no open question touches `TIME_WINDOW`); window storage in UTC per `skypermit/docs/01-data-model.md` ("Time handling"); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator at the registration default `authorisation_level` `L1`. Zone `DNI-OPN-1` requires `L1`, so the `ZONE` gate's authorisation check (`OH-1 §4`) passes.
- Pilot `Advance Probe <run-id>` registered with rating `R_BASIC` and `certified_on` set to 3 months before the chosen `window_start` (a past date). `R_BASIC` covers `OPEN` zones (`OH-1 §2.1`). Certification currency is 18 months from `certified_on`, checked against `window_start` and not against the current date (`OH-1 §2.3`), so it is still current on the far-future `window_start`. `PILOT` passes.
- Aircraft with `mtom_grams` 2000 (band `C1`: above 900 g, up to 3,500 g). It is far from both band boundaries (`06 §3`) and `DNI-OPN-1` permits `C0`–`C3`, so `AIRCRAFT` passes.
- Zone `DNI-OPN-1` (`OPEN`, ceiling 120 m, no curfew, active; `06 §4`). Altitude 100 m is within the ceiling and the zone is active, so `ZONE` passes.
- Window values (browser local time, `datetime-local`, converted to UTC on create): `window_start` 75 days from today at 12:00, `window_end` the same day at 13:00. This is 15 days beyond the 60-day limit, so the advance-booking condition fails and is nowhere near the boundary. The other `TIME_WINDOW` conditions hold: lead time is far above 6 hours (`TSD-4 §2.1`), duration is 60 minutes (within 15–240, `TSD-4 §3`), `DNI-OPN-1` has no curfew, and the aircraft has no other `APPROVED` or `UNDER_REVIEW` request (`TSD-4 §5`). So `TSD-4 §2.2` is the only failing condition.
- The create form has no maximum date on the window inputs, so the value is accepted at creation and the failure surfaces only at validate.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `DNI-OPN-1` in `flight-request-zone-select`.
3. Select `Advance Probe <run-id>` in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` (75 days from today, 12:00) and `flight-request-window-end-input` (same day, 13:00), and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT` and `flight-request-gate-result-ZONE` have `data-gate-status="PASS"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="FAIL"`.
- Underlying validate result: failing gate is `TIME_WINDOW`, citing `TSD-4 §2.2` (booked more than 60 days before `window_start`).
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `TIME_WINDOW` gate condition "Maximum advance booking" (`TSD-4 §2.2`), isolated from the lead-time, duration, curfew and overlap conditions and from the three earlier gates, which are all set up to pass. As the last gate in the order `PILOT → AIRCRAFT → ZONE → TIME_WINDOW`, it also confirms that the earlier gates are reported as passed rather than not evaluated.

**Not asserted:** the exact message text on the `TIME_WINDOW` card, and whether the card displays the `rule_reference` as text. `04` promises only a per-gate pass/fail result for "Check before submitting".

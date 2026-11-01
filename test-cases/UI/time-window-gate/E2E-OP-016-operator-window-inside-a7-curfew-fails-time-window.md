# E2E-OP-016: Window inside the A-7 curfew (23:00–05:00) of KBP-CTR-3 fails the TIME_WINDOW gate

**Doc ref:** `skypermit/docs/06-business-rules.md` — `A-7 §1` (§1.4 curfew table, §4, §6; `A-7` narrows `ZC-2026.1`'s 22:00–06:00 to 23:00–05:00 for `KBP-CTR-3`/`ODS-CTR-5` and governs); `skypermit/docs/01-data-model.md` ("Time handling"); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); "Check before submitting" per `skypermit/docs/04-frontend-spec.md`; `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator whose `authorisation_level` is `L2` (registration always starts at `L1`; raising it is an out-of-band admin action per `04`). `L2` meets `KBP-CTR-3`'s required level, so the `ZONE` authorisation check (`OH-1 §4`) passes.
- Pilot `Curfew Probe <run-id>` registered with rating `R_ADVANCED` and `certified_on` three months before the chosen `window_start`. `R_ADVANCED` covers `CONTROLLED` zones (`OH-1 §2.1`) and the certification is current (18 months, checked against `window_start`, `OH-1 §2.3`), so `PILOT` passes.
- Aircraft with `mtom_grams` 2000 (band `C1`: above 900 g, up to 3,500 g inclusive, `06 §3`). It is well clear of the 900 g and 3,500 g boundaries and inside `KBP-CTR-3`'s `permitted_bands` `C0`–`C2`, so `AIRCRAFT` passes.
- Zone `KBP-CTR-3` (`CONTROLLED`, ceiling 120 m, `L2`, active, curfew 23:00–05:00 per `A-7 §1`). Altitude 100 m is within the ceiling and the zone is active, so `ZONE` passes.
- Window values: `window_start` 7 days from now at 01:00, `window_end` the same day at 02:00 (browser-local time, as entered in the `datetime-local` inputs). Assumption: the browser runs in UTC or in Ukrainian local time (UTC+2/+3). Either way the window lies inside 23:00–05:00 zone-local time (UTC browser: 03:00–04:00 or 04:00–05:00 Kyiv time; Ukrainian browser: 01:00–02:00). It is deep inside the A-7 curfew and therefore also inside the superseded 22:00–06:00, but the zone is an A-7 zone, so the cited rule is `A-7 §1`.
- Other `TIME_WINDOW` conditions hold, so the curfew is the only failure: lead time well over 6 hours, less than 60 days of advance booking, duration 60 minutes (within 15–240), and the aircraft has no other `APPROVED` or `UNDER_REVIEW` request (no overlap).

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `KBP-CTR-3` in `flight-request-zone-select`.
3. Select `Curfew Probe <run-id>` in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT` and `flight-request-gate-result-ZONE` have `data-gate-status="PASS"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="FAIL"`.
- Underlying validate result: failing gate is `TIME_WINDOW`, `rule_reference` `A-7 §1` (curfew, `KBP-CTR-3`/`ODS-CTR-5`).
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `TIME_WINDOW` condition "Falls within curfew — `KBP-CTR-3`/`ODS-CTR-5`" (`A-7 §1`), isolated as the last gate: every earlier gate and every other `TIME_WINDOW` condition is set to pass. It also guards the amendment: `A-7` overrides `ZC-2026.1`'s general curfew for these two zones, so the failure must cite `A-7 §1`, not `ZC-2026.1 §3`.

**Not asserted:** the exact message text on the `TIME_WINDOW` card, and whether the card displays the `rule_reference` as text; `04` promises only a per-gate pass/fail result for "Check before submitting". The exact timezone used for "zone-local time": the docs (`01` "Time handling", `06 §1.4`) do not name one, so the case uses a window that is inside the curfew under UTC or Ukrainian local time. Behaviour at the curfew edges (22:00–23:00, 05:00–06:00, the old `ZC-2026.1` boundaries) is out of scope here.

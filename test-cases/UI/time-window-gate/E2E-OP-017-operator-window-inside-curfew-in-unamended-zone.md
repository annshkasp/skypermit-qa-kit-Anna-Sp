# E2E-OP-017: Window inside the 22:00–06:00 curfew of an unamended zone fails the TIME_WINDOW gate

**Doc ref:** `skypermit/docs/06-business-rules.md` — `ZC-2026.1 §3` (§1.4 curfew table, §3, §4, §6; `LVV-RST-2` is not amended by `A-7`, so the `ZC-2026.1` value 22:00–06:00 applies); `skypermit/docs/01-data-model.md` ("Time handling"); `skypermit/docs/07-clarifications.md` (no conflict with `06` for this rule); picker behaviour per `skypermit/docs/04-frontend-spec.md` ("The form does not pre-filter", "Check before submitting"); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator whose `authorisation_level` is `L3` (registration always starts at `L1`; raising it is an out-of-band admin action per `04`). `L3` meets `LVV-RST-2`'s required level, so the `ZONE` authorisation check (`OH-1 §4`) passes.
- Pilot `Curfew Probe <run-id>` registered with rating `R_BVLOS` and `certified_on` three months before the chosen `window_start`. `R_BVLOS` covers `RESTRICTED` zones (`OH-1 §2.1`) and the certification is current (18 months, checked against `window_start`, `OH-1 §2.3`), so `PILOT` passes.
- Aircraft with `mtom_grams` 2000 (band `C1`: above 900 g, up to 3,500 g inclusive). It is far from both band boundaries and `C1` is in `LVV-RST-2`'s `permitted_bands` (`C0`–`C1`), so `AIRCRAFT` passes.
- Zone `LVV-RST-2` (`RESTRICTED`, ceiling 60 m, `L3`, active, curfew 22:00–06:00 per `ZC-2026.1 §3`, not amended by `A-7`; seeded as 22:00–06:00). Altitude 50 m is within the 60 m ceiling and the zone is active, so `ZONE` passes.
- Window values (entered in the browser's timezone, converted to UTC on create): `window_start` 7 days from now at 01:00, `window_end` the same day at 02:00. Duration is 60 minutes (within 15–240), lead time is more than 6 hours, advance booking is less than 60 days, and the aircraft has no other `APPROVED` or `UNDER_REVIEW` request, so every other `TIME_WINDOW` condition passes and curfew is the only failure.
- Timezone assumption: `01:00–02:00` is deep inside 22:00–06:00 whether the browser runs in UTC (01:00 UTC is 03:00/04:00 in Ukraine) or in Ukrainian local time (UTC+2/+3), so the window is inside the curfew in either case. Avoid DST-change days.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `LVV-RST-2` in `flight-request-zone-select`.
3. Select `Curfew Probe <run-id>` (`R_BVLOS`) in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `50`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT` and `flight-request-gate-result-ZONE` have `data-gate-status="PASS"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="FAIL"`.
- Underlying validate result: failing gate is `TIME_WINDOW`, citing `ZC-2026.1 §3` (window falls within the curfew of a zone not covered by `A-7`; `A-7 §1` is not the cited reference for this zone).
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `TIME_WINDOW` gate condition "Falls within curfew — other zones" (`ZC-2026.1 §3`), isolated from the earlier gates and from the other `TIME_WINDOW` conditions, which are all set up to pass. It also guards the split of curfew citations: `LVV-RST-2` must cite `ZC-2026.1 §3`, not `A-7 §1`, which belongs to `KBP-CTR-3` and `ODS-CTR-5` only.

**Not asserted:** the exact message text on the `TIME_WINDOW` card, and whether the card displays the `rule_reference` as text; `04` promises only a per-gate pass/fail result for "Check before submitting". The exact timezone used for "local zone time": the docs (`01` "Time handling", `06 §1.4`) don't name one.

# E2E-OP-019: Window that starts before 23:00 and runs into the A-7 curfew of KBP-CTR-3 fails the TIME_WINDOW gate, citing A-7 §1

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `A-7 §1` (§1.4 "Curfew" row: no part of the window may fall inside the curfew, evaluated minute-by-minute; §1.4 curfew table: `KBP-CTR-3` 23:00–05:00 per `A-7 §1`, overriding `ZC-2026.1`'s 22:00–06:00; §6 `rule_reference` values); `Confluence SD1 «01 — Data Model»` ("Time handling"); `Confluence SD1 «03 — API Contract»` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13, "The `422` body"); `Confluence SD1 «04 — Frontend Scope»` ("Check before submitting"); Jira SKY-8 AC1–AC4

**Role(s):** Operator

**Preconditions:**
- The browser runs in the `Europe/Kyiv` timezone, so the values typed into the `datetime-local` inputs are `KBP-CTR-3` zone-local time. Avoid a DST-change day.
- Logged-in operator whose `authorisation_level` is `L2` (registration always starts at `L1`; raising it is an out-of-band admin action per `04`). `L2` meets `KBP-CTR-3`'s required level, so the `ZONE` authorisation check (`OH-1 §4`) passes.
- Pilot `Curfew Edge <run-id>` registered with rating `R_ADVANCED` and `certified_on` three months before the chosen `window_start`. `R_ADVANCED` covers `CONTROLLED` zones (`OH-1 §2.1`) and the certification is current (`OH-1 §2.3`), so `PILOT` passes.
- Aircraft with `mtom_grams` 2000 (band `C1`, `06 §3`), inside `KBP-CTR-3`'s `permitted_bands` `C0`–`C2`, so `AIRCRAFT` passes.
- Zone `KBP-CTR-3` (`CONTROLLED`, ceiling 120 m, `L2`, active, curfew 23:00–05:00 per `A-7 §1`). Altitude 100 m is within the ceiling, so `ZONE` passes.
- Window values: `window_start` 7 days from now at 22:30, `window_end` the same day at 23:30. The first 30 minutes are outside the A-7 curfew and the last 30 minutes are inside it.
- Every other `TIME_WINDOW` condition holds: lead time over 6 hours, under 60 days of advance booking, duration 60 minutes (within 15–240), and the aircraft has no other `APPROVED` or `UNDER_REVIEW` request.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `KBP-CTR-3` in `flight-request-zone-select`.
3. Select `Curfew Edge <run-id>` in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT` and `flight-request-gate-result-ZONE` have `data-gate-status="PASS"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="FAIL"`, and its content shows the rule reference `A-7 §1`, not `ZC-2026.1 §3`.
- Underlying validate result: failing gate is `TIME_WINDOW`, `rule_reference` `A-7 §1`.
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** Covers the "any part of the window" partition of the curfew rule (`06 §1.4`, SKY-8 AC1). The window starts outside the A-7 curfew and only its tail enters it, so a check of `window_start` alone would wrongly pass it. It also guards the citation (SKY-8 AC2): `KBP-CTR-3` is an `A-7` zone, so the failure must cite `A-7 §1`, never the superseded `ZC-2026.1 §3`. Every earlier gate and every other `TIME_WINDOW` condition is set up to pass.

**Not asserted:** the exact message text on the `TIME_WINDOW` card.

**Decisions outside SD1:** `04` promises only a per-gate pass/fail result for "Check before submitting". Asserting the rule reference on the card follows SKY-8 AC2 (QA decision, 2026-12-20). The docs (`01` "Time handling", `06 §1.4`) don't name the zone-local timezone; per QA decision of 2026-12-20 it is Kyiv time (`Europe/Kyiv`), as the app implements it.

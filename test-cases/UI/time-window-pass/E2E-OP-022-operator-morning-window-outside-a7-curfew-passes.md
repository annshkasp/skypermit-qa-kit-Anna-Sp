# E2E-OP-022: Window 05:15–06:00 in KBP-CTR-3, outside the A-7 curfew but inside the superseded ZC-2026.1 curfew, passes every gate

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — §1.4 curfew table (`KBP-CTR-3` 23:00–05:00 per `A-7 §1`, which narrows `ZC-2026.1`'s 22:00–06:00; `A-7 §4`: the amendment governs where the two disagree), §1.4 "Curfew" row, §4 zone catalogue; `Confluence SD1 «01 — Data Model»` ("Time handling"); `Confluence SD1 «03 — API Contract»` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `Confluence SD1 «04 — Frontend Scope»` ("Check before submitting"); Jira SKY-8 (context: A-7 replaces the ZC-2026.1 value for this zone)

**Role(s):** Operator

**Preconditions:**
- The browser runs in the `Europe/Kyiv` timezone, so the values typed into the `datetime-local` inputs are `KBP-CTR-3` zone-local time. Avoid a DST-change day.
- Logged-in operator whose `authorisation_level` is `L2` (raised out-of-band per `04`), so the `ZONE` authorisation check (`OH-1 §4`) passes.
- Pilot `Curfew Edge <run-id>` registered with rating `R_ADVANCED` and `certified_on` three months before the chosen `window_start`, so `PILOT` passes (`OH-1 §2.1`, `OH-1 §2.3`).
- Aircraft with `mtom_grams` 2000 (band `C1`, `06 §3`), inside `KBP-CTR-3`'s `permitted_bands` `C0`–`C2`, so `AIRCRAFT` passes.
- Zone `KBP-CTR-3` (`CONTROLLED`, ceiling 120 m, `L2`, active, curfew 23:00–05:00 per `A-7 §1`). Altitude 100 m is within the ceiling, so `ZONE` passes.
- Window values: `window_start` 7 days from now at 05:15, `window_end` the same day at 06:00. The whole window is after the A-7 curfew end (05:00) but inside the general `ZC-2026.1` value (22:00–06:00).
- Every other `TIME_WINDOW` condition holds: lead time over 6 hours, under 60 days of advance booking, duration 45 minutes (within 15–240), and the aircraft has no other `APPROVED` or `UNDER_REVIEW` request.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `KBP-CTR-3` in `flight-request-zone-select`.
3. Select `Curfew Edge <run-id>` in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above, and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT`, `flight-request-gate-result-ZONE` and `flight-request-gate-result-TIME_WINDOW` all have `data-gate-status="PASS"`.
- Underlying validate result: all four gates pass; no failing gate and no `rule_reference`.
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** The morning counterpart of E2E-OP-021: 05:00–06:00 is curfew under the superseded `ZC-2026.1` value but not under `A-7 §1`, so a pass here proves the amendment is applied to both ends of the curfew, not just the evening start. With E2E-OP-020 it brackets the morning edge of the A-7 curfew from both sides.

**Not asserted:** behaviour at the 05:00 boundary itself; that is covered by E2E-OP-025 (window starting at 04:59 fails) and E2E-OP-026 (window starting at 05:00 passes).

**Decisions outside SD1:** the docs (`01` "Time handling", `06 §1.4`) don't name the zone-local timezone; per QA decision of 2026-12-20 it is Kyiv time (`Europe/Kyiv`), as the app implements it.

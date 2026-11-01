# E2E-OP-015: A 300 minute flight window fails the TIME_WINDOW gate on duration

**Doc ref:** `skypermit/docs/06-business-rules.md` — `TSD-4 §3` (§1.4, §6); zone values per §4 and `skypermit/docs/01-data-model.md` ("Time handling"); picker behaviour per `skypermit/docs/04-frontend-spec.md` ("The form does not pre-filter"); stop-at-first-failure and validate-never-changes-state per `skypermit/docs/03-api-contract.md` ("Gate pipeline (shared by `submit` and `validate`)", endpoint 13); `DRAFT` per `skypermit/docs/02-state-machine.md` ("States")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator at the default `authorisation_level` `L1` (set at registration, no out-of-band step). `DNI-OPN-1` requires `L1`, so the `ZONE` gate's authorisation check (`OH-1 §4`) passes.
- Pilot `Duration Probe <run-id>` registered with rating `R_BASIC` and `certified_on` three months before the chosen `window_start`. `R_BASIC` covers `OPEN` zones (`OH-1 §2.1`) and the certification is current (18 months from `certified_on`, checked against `window_start`, `OH-1 §2.3`), so `PILOT` passes.
- Aircraft with `mtom_grams` 2000 (band `C1`: above 900 g, up to 3,500 g inclusive). It is well away from the band boundaries in `06 §3`. `C1` is in `DNI-OPN-1`'s `permitted_bands` (`C0`–`C3`), so `AIRCRAFT` passes.
- Zone `DNI-OPN-1` (`OPEN`, ceiling 120 m, active, no curfew). Altitude 100 m is within the ceiling and the zone is active, so `ZONE` passes. With no curfew, the curfew condition (`A-7 §1` / `ZC-2026.1 §3`) cannot fail.
- Window values (picked in the browser's local timezone, converted to UTC on create): `window_start` 7 days from now at 10:00, `window_end` the same day at 15:00. The duration is 300 minutes, above the 240 minute maximum (`TSD-4 §3`: 15–240 inclusive). `window_end` is after `window_start`, so the request can be created. This is the only `TIME_WINDOW` condition that fails: lead time is 7 days (at least 6 hours, `TSD-4 §2.1`), advance booking is 7 days (at most 60 days, `TSD-4 §2.2`), and the aircraft has no other `APPROVED` or `UNDER_REVIEW` request (`TSD-4 §5`).
- A 300 minute window was chosen over a sub-15 minute one. Checked against the create form (`app/operator/requests/new/page.tsx`), `POST /flight-requests` (`app/api/v1/flight-requests/route.ts`) and `supabase/migrations/0001_init.sql`: creation only rejects `window_end` not after `window_start` (`window_valid` constraint), so either duration is accepted at creation and fails only at validate.

**Steps:**
1. Click `operator-nav-new-request`.
2. Select `DNI-OPN-1` in `flight-request-zone-select`.
3. Select `Duration Probe <run-id>` (`R_BASIC`) in `flight-request-pilot-select`.
4. Select the 2000 g aircraft in `flight-request-aircraft-select`.
5. Fill in `flight-request-window-start-input` and `flight-request-window-end-input` with the window values above (10:00 and 15:00 on the same day, 7 days from now), and `flight-request-altitude-input` with `100`.
6. Click `flight-request-create-submit-button`. The request detail view opens in `DRAFT`.
7. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- The request is created: the 300 minute window is not rejected at creation, only at validate.
- `flight-request-gate-result-PILOT`, `flight-request-gate-result-AIRCRAFT` and `flight-request-gate-result-ZONE` have `data-gate-status="PASS"`.
- `flight-request-gate-result-TIME_WINDOW` has `data-gate-status="FAIL"`.
- Underlying validate result: failing gate is `TIME_WINDOW`, citing `TSD-4 §3` (duration out of range).
- `flight-request-detail-state` still shows `DRAFT`, because validate never changes state.

**Rationale:** `TIME_WINDOW` gate condition "Duration" (`TSD-4 §3`, 15–240 minutes inclusive), isolated from the earlier gates and from the other `TIME_WINDOW` conditions, which are all set up to pass. It is the last gate, so the three `PASS` cards show it is the first failure in the pipeline.

**Not asserted:** the exact message text on the `TIME_WINDOW` card, and whether the card displays the `rule_reference` as text. `04` promises only a per-gate pass/fail result for "Check before submitting". The 15 and 240 minute boundaries (inclusive) and the sub-15 minute variant are left to other cases.

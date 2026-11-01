# E2E-OP-009: Pilot whose certification lapsed by the flight window fails the PILOT gate

**Doc ref:** `skypermit/docs/06-business-rules.md` — `OH-1 §2.3` (§1.1, §2, §6); zone catalogue §4; `skypermit/docs/04-frontend-spec.md` ("Operator portal", "The form does not pre-filter")

**Role(s):** Operator

**Preconditions:**
- Logged-in operator (registered via `/register`, so `authorisation_level` is `L1`).
- Pilot registered via `/operator/pilots`: `rating` `R_BASIC`, `certified_on` = run date minus 19 months (for a run on 2026-11-01: `2025-04-01`). The 18-month currency period ended 1 month before the run date and so also before any `window_start` used below. No grace period applies (`06 §2`).
- Aircraft registered via `/operator/aircraft` with `mtom_grams` `2000` (band `C1`, `06 §3`).
- Zone `DNI-OPN-1` (seed data; `OPEN`, ceiling 120 m, bands `C0`–`C3`, `L1`, no curfew; `06 §4`).
- Why the rating condition holds: `R_BASIC` permits `OPEN` zones (`OH-1 §2.1`, `06 §1.1`), so currency is the only failing `PILOT` condition.
- Why later gates would pass: `C1` is in `DNI-OPN-1` `permitted_bands` (`AIRCRAFT`); altitude 100 m is at most the 120 m ceiling and `L1` meets the required `L1` (`ZONE`); the window below is 60 minutes, starts 3 days after the run date (more than 6 hours, less than 60 days), and the zone has no curfew (`TIME_WINDOW`). The aircraft has no other requests.

**Steps:**
1. Open the new request form at `/operator/requests/new`. Select zone `DNI-OPN-1` in `flight-request-zone-select`, the lapsed pilot in `flight-request-pilot-select` and the `2000` g aircraft in `flight-request-aircraft-select`.
2. Enter `flight-request-window-start-input` = run date + 3 days, 10:00, and `flight-request-window-end-input` = the same day, 11:00. Enter `flight-request-altitude-input` = `100`, and `flight-request-purpose-textarea` = `Pilot currency check`.
3. Click `flight-request-create-submit-button`. The request is created in `DRAFT` and its detail panel is shown.
4. Click `flight-request-validate-button` ("Check before submitting").

**Expected result:**
- `flight-request-gate-result-PILOT` has `data-gate-status="FAIL"` and shows the rule reference `OH-1 §2.3`. The `PILOT` gate is the failing gate.
- `flight-request-gate-result-AIRCRAFT`, `flight-request-gate-result-ZONE` and `flight-request-gate-result-TIME_WINDOW` have `data-gate-status="NOT_EVALUATED"`, because evaluation stops at the first failure.
- The request stays in `DRAFT` (`flight-request-detail-state`), since validate never changes state. The submit and validate buttons are still shown.
- Steps 1 and 2 are accepted without any client-side refusal of the lapsed pilot (no pre-filtering).

**Rationale:** Covers the `PILOT` gate's "Certification not current" condition (`OH-1 §2.3`, 18 months from `certified_on`, no grace period). Every other condition is satisfied, so the first and only failure is the currency rule. `validate` is used because this is a pure gate-logic case and it leaves the request in `DRAFT`.

**Not asserted:** the exact wording of the failure message.

**Note:** `04-frontend-spec.md` does not list the `data-testid`s for the request form or the gate results. The values above are taken from the `skypermit` app code (`app/operator/requests/new/page.tsx`, `components/FlightRequestPanel.tsx`, `components/GateResultsPanel.tsx`). The names in `examples.md` (`zone-picker`, `flight-request-check-button` and similar) do not exist in the app. The request form has no validate button of its own, so validate runs from the detail panel after the `DRAFT` is created.

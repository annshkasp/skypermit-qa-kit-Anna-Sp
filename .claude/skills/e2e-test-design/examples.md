# Worked examples

Six test cases in the format defined by `templates.md`, covering the
patterns called out in `SKILL.md`. These are design artifacts (what to
test and why), not implementation code — no framework is chosen yet.
`E2E-OP-002` (illegal re-submit) is filled out in `templates.md`
itself — not repeated here.

**Selectors.** The `data-testid` values below were checked against the
`skypermit` app code (`app/**`, `components/**`) on 2026-11-01. `04` only
requires that every interactive element has a stable `data-testid` and
names a few values, so the code is where the actual values live. Before
writing a new case, still grep `../skypermit/app` and
`../skypermit/components` for each value you use: if one has gone, that's
a bug to report against `skypermit`, not a reason to switch selectors.

Values used in the operator flow:

| Element | `data-testid` |
|---|---|
| Nav: new request / my requests | `operator-nav-new-request` / `operator-nav-requests` |
| Create form pickers | `flight-request-zone-select`, `flight-request-pilot-select`, `flight-request-aircraft-select` |
| Create form inputs | `flight-request-window-start-input`, `flight-request-window-end-input`, `flight-request-altitude-input`, `flight-request-purpose-textarea` |
| Create the request (`DRAFT`) | `flight-request-create-submit-button` |
| "Check before submitting" (validate) | `flight-request-validate-button` |
| Submit | `flight-request-submit-button` |
| Cancel | `flight-request-cancel-button` |
| Request state badge | `flight-request-detail-state` |
| Per-gate result card | `flight-request-gate-result-<GATE>`, with `data-gate-status` |
| "My requests" state filter / row | `flight-request-list-state-filter` / `flight-request-list-row-<id>` |

**Validate is not on the create form.** "Check before submitting" and
submit appear on the request panel once the request exists in `DRAFT`
(`components/FlightRequestPanel.tsx`). A gate case therefore creates the
request first (`flight-request-create-submit-button`), then validates.

### E2E-OP-001: Legal transition, DRAFT through submit to UNDER_REVIEW

**Doc ref:** `Confluence SD1 «02 — Request Lifecycle»` (transition table,
`DRAFT`→submit→`SUBMITTED`→`UNDER_REVIEW`)

**Role(s):** Operator

**Preconditions:**
- Logged-in operator with one registered pilot (current certification,
  matches a permitted zone class) and one registered aircraft (weight band
  within a zone's `permitted_bands`).
- No existing request for that aircraft overlapping the chosen window.

**Steps:**
1. Click `operator-nav-new-request`.
2. Fill the request creation form: `flight-request-zone-select`,
   `flight-request-pilot-select`, `flight-request-aircraft-select`,
   `flight-request-window-start-input`, `flight-request-window-end-input`,
   `flight-request-altitude-input`, `flight-request-purpose-textarea` — a
   combination expected to pass all four gates.
3. Click `flight-request-create-submit-button`. The request panel shows
   `flight-request-detail-state` = `DRAFT`.
4. Click `flight-request-submit-button`.

**Expected result:**
- `flight-request-detail-state` shows `UNDER_REVIEW`.
- "My requests" (`operator-nav-requests`), filtered to `UNDER_REVIEW` via
  `flight-request-list-state-filter`, includes the request's
  `flight-request-list-row-<id>`.

**Rationale:** Establishes the baseline legal transition that every
gate-failure case below is contrasted against.

---

### E2E-OP-003: PILOT gate failure surfaced via "Check before submitting"

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `OH-1 §2.3`
("Certification not current", §6 rule_reference table)

**Role(s):** Operator

**Preconditions:**
- Logged-in operator with a pilot whose certification lapsed (>18 months
  since `certified_on` relative to the chosen `window_start`) — designed to
  fail `PILOT` specifically.
- The pilot's rating covers the zone's class (`OH-1 §2.1`), so currency is
  the only `PILOT` failure. `PILOT` is the first gate, so nothing runs
  before it; aircraft, zone and time window are valid too, so the case
  isolates this one rule.

**Steps:**
1. Click `operator-nav-new-request` and fill the form with that pilot and
   an otherwise-valid combination.
2. Click `flight-request-create-submit-button` (request created in
   `DRAFT`).
3. Click `flight-request-validate-button` (validate), not submit.

**Expected result:**
- `flight-request-gate-result-PILOT` has `data-gate-status="FAIL"`; the
  other gate cards are not evaluated (gates stop at the first failure).
- Underlying validate result: failing gate `PILOT`, `rule_reference`
  `OH-1 §2.3`.
- `flight-request-detail-state` still shows `DRAFT` — validate never
  changes state.

**Rationale:** Exercises the "gates stop at first failure" ordering:
`PILOT` fails first, so no later gate is evaluated. Also exercises
`validate` as the low-cost gate-assertion path called out in `SKILL.md`.

---

### E2E-OP-004: Form does not pre-filter an invalid aircraft/zone pairing

**Doc ref:** `Confluence SD1 «04 — Frontend Scope»` ("The form does not
pre-filter"); gate assignment confirmed in `Confluence SD1 «07 — Clarifications — Answers From the Business Rules Owner»`
item 1 — `rule_reference` is `ZC-2026.1 §2` (per page 06 §6)

**Role(s):** Operator

**Preconditions:**
- Logged-in operator with an aircraft whose weight band is not in the
  target zone's `permitted_bands`, and a pilot who passes `PILOT` for that
  zone.

**Steps:**
1. Click `operator-nav-new-request`. Select that zone
   (`flight-request-zone-select`) and that aircraft
   (`flight-request-aircraft-select`) together, plus the pilot and valid
   window and altitude.
2. Confirm the picker does not prevent or grey out the combination.
3. Click `flight-request-create-submit-button`, then
   `flight-request-validate-button`.

**Expected result:**
- The picker allows the selection — no client-side filtering.
- `flight-request-gate-result-AIRCRAFT` has `data-gate-status="FAIL"`:
  validate reports `AIRCRAFT` as the failing gate (per
  page 07 item 1, this rule lives in the aircraft gate, not
  the zone gate, despite `ZC-2026.1 §2`'s literal wording).

**Rationale:** Directly tests the documented "form does not pre-filter"
contract. A regression here (the picker suddenly filtering) would be a
silent, undocumented UI behavior change worth catching even though it
might look like an improvement.

---

### E2E-X-001: Cross-role flow — operator submits, reviewer approves

**Doc ref:** `Confluence SD1 «02 — Request Lifecycle»` (`UNDER_REVIEW`→
approve→`APPROVED`); auth mechanisms per
`Confluence SD1 «04 — Frontend Scope»`

**Role(s):** Operator → Reviewer (handoff after step 1)

**Preconditions:**
- A request in `UNDER_REVIEW` (e.g. the result of `E2E-OP-001`).

**Steps:**
1. As operator (session cookie): click `operator-nav-requests`, confirm
   the request's `flight-request-list-row-<id>` shows `UNDER_REVIEW`. End
   the operator portion here — do not carry this session into the next
   step.
2. As reviewer (no login): click `role-switcher-reviewer`, enter the
   reviewer id in `reviewer-id-input` (sent as `X-Reviewer-Id`), open the
   queue (`reviewer-nav-queue`), open the request's
   `reviewer-queue-row-<id>` (all four gate results visible), click
   `reviewer-approve-button`.

**Expected result:**
- `reviewer-request-detail-state` shows `APPROVED`.
- Switching back to the operator view (same or a fresh session) shows the
  updated state.

**Rationale:** Validates the two auth mechanisms independently and the
clean handoff between them — the most common way a test accidentally
leaks one identity into the other is by reusing a single browser
context/cookie jar across both halves without resetting it.

---

### E2E-OP-005: Cancellation deadline boundary on an APPROVED request

**Doc ref:** `Confluence SD1 «02 — Request Lifecycle»` ("Cancellation
deadline")

**Role(s):** Operator

**Preconditions:**
- Variant (a): an `APPROVED` request with `window_start` more than 2 hours
  away.
- Variant (b): an `APPROVED` request with `window_start` less than 2 hours
  away.

**Steps:**
1. Open the request from "My requests" (`flight-request-list-row-<id>`).
2. Click `flight-request-cancel-button`.

**Expected result:**
- Variant (a): succeeds, `flight-request-detail-state` shows `CANCELLED`.
- Variant (b): refused — UI shows an error, `flight-request-detail-state`
  remains `APPROVED`. This is a state-transition rule, not a gate result —
  the UI's error presentation should not resemble a `422` gate-failure
  display.

**Rationale:** The 2-hour boundary is easy to get backwards (off by one on
which side is legal) and easy to conflate with a gate failure in the UI's
error handling — worth a dedicated boundary case rather than folding it
into a generic cancel-flow test.

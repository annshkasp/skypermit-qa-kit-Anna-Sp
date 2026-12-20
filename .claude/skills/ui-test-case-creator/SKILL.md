---
name: ui-test-case-creator
description: Use when designing, writing, extending or reviewing UI/E2E test cases for SkyPermit's operator portal or reviewer queue in this QA kit — cases that drive the app through its forms and screens and bind only to data-testid selectors. Derives the full case set with equivalence partitioning, boundary value analysis and state-transition testing, traces every case to Confluence SD1, and writes one file per case under test-cases/UI/<module>/. Do not use for API test cases (direct HTTP calls to /api/v1, status codes, error body shape): those belong to the separate API test-case skill. Not for choosing or configuring a test framework, and not for verifying an existing case against the docs (use the test-case-verifier agent).
argument-hint:  "Which screen, flow or rule should the UI test cases cover?"
allowed-tools: mcp__atlassian__getConfluenceContent, mcp__atlassian__searchConfluence
---

# UI test case creator for SkyPermit

This skill writes **UI/E2E test cases only**: every step goes through the
operator portal or reviewer queue and acts on a `data-testid`. If a
scenario can only be exercised by calling `/api/v1` directly (a crafted
request body, a header the UI never sends, an illegal transition no screen
offers), it is out of scope here: leave it to the separate API test-case
skill and list it under **Handed to API** in the reply.

This skill is about *deciding what to test and how to structure the test*,
not about framework mechanics. No E2E framework is chosen yet in this repo
— don't assume Playwright, Cypress, or anything else is in use until it
appears in a `package.json` here. This skill applies regardless of which
framework eventually lands.

Before designing any test, read Confluence page «04 — Frontend Scope» in
full (the two portals, the `data-testid` contract) and skim
«02 — Request Lifecycle» and «06 — Business Rules» for the
scenario you're covering. Don't re-derive facts already captured below —
they're pulled from those docs, but the docs are the source of truth if
anything drifts. Page ids and how to read them: `CLAUDE.md`,
"Requirements in Confluence". `data-testid` values themselves come from
the code (`../skypermit/app`, `../skypermit/components`), not from
Confluence.

## Selector discipline

- **Only bind to `data-testid`.** Never fall back to text content, CSS
  classes, or DOM structure. If a `data-testid` seems to be missing on an
  element you need, that's a bug to report against `skypermit`, not a
  license to use a different selector.
- Treat `data-testid` values as a stable contract across test runs. If a
  test starts failing because a selector disappeared or changed, check
  whether `skypermit`'s frontend spec changed intentionally before assuming
  the test is wrong.
- Known selector churn: `operator-id-input` no longer exists (removed when
  real operator login landed). Its replacements are `operator-login-link`,
  `operator-register-link` (logged out) and `operator-session-info`,
  `operator-logout-button` (logged in). Don't write a test against the old
  selector.

## Two portals, two auth mechanisms — never mix them in one test flow

- **Operator portal**: real login via Supabase Auth (session cookie from
  `/login` or `/register`). A test acting as operator drives the UI login
  flow (or seeds a session directly, if the eventual framework supports
  that) — it never types a reviewer header.
- **Reviewer queue**: identified by an `X-Reviewer-Id` value typed into the
  header UI — not a login, no session. A test acting as reviewer sets that
  header/value and never authenticates as an operator.
- A single test *can* legitimately span both roles (e.g. operator submits →
  reviewer approves), but it must switch identity mechanisms cleanly at the
  handoff point — don't try to carry operator session state into the
  reviewer half or vice versa.

## Design tests around the state machine, not just the happy path

Source: «02 — Request Lifecycle». Seven states, and **any
transition not explicitly listed is illegal and must surface as an error**
— including transitions that look plausible, like re-submitting something
already `UNDER_REVIEW`, or cancelling something already `COMPLETED`.

For any UI flow that triggers a state transition, design at least:
1. The legal transition, asserting the resulting state is reflected in the
   UI (e.g. request detail view, "My requests" list filter).
2. All illegal transition attempts from that same screen, if the UI exposes
   an action that could be raced or re-triggered (e.g. double-clicking
   submit, or navigating back and re-submitting) — confirm the UI doesn't
   silently succeed or show a misleading state.
3. The `APPROVED → cancel` deadline edge: cancellation is only legal more
   than 2 hours before `window_start`. This is a state-machine rule, not a
   gate — design a test near that boundary, not just far inside or outside
   it.

## Design tests around the gate pipeline, not just pass/fail

Source: «06 — Business Rules» and
«07 — Clarifications». Four gates evaluate in fixed order — `PILOT →
AIRCRAFT → ZONE → TIME_WINDOW` — and stop at the first failure.

- **The request form does not pre-filter.** Pilot, aircraft, and zone
  pickers show every option regardless of business rules. A key test
  category is: deliberately pick an invalid combination in the form, then
  assert the failure surfaces at `validate`/`submit` time with the correct
  gate named — not that the form somehow prevented the selection.
- Because gates stop at first failure, a test asserting "gate X fails"
  must set up a scenario where every gate *before* X would pass, or the UI
  will report the earlier gate instead. Don't construct a scenario with two
  simultaneous gate failures and assert on the later one.
- Use the **"Check before submitting"** button (`validate`) as a
  lower-cost way to assert gate outcomes without committing a state
  transition — prefer it for pure gate-logic tests, and reserve actual
  `submit` for tests that also need to verify the resulting state change.
- Note: a scenario can pass `validate` and still fail at `submit` (aircraft
  schedule overlap only counts `APPROVED`/`UNDER_REVIEW` requests, and
  another request can be approved in between). If a test needs this to be
  deterministic, control for it explicitly rather than treating it as
  flake.

## Derive the full case set with test design techniques

Don't stop at one happy path and one failure. For the screen, flow or rule
you were asked to cover, derive **every** case the three techniques below
call for, then write each one up. Take partitions, boundaries and
transitions only from the docs (`01` fields and enums, `02` transition
table, `06`/`07` thresholds and zone catalogue, `04` screens); never
invent a limit or a precision.

### 1. Equivalence partitioning (EP)

- For each input or rule in scope (a form field, a picker, a gate
  condition), list its **valid** and **invalid** partitions with the doc
  section each comes from (e.g. pilot licence valid / expired / missing a
  required rating; zone active / inactive; aircraft within / outside the
  zone's weight band).
- **One invalid partition per case.** Gates stop at the first failure, so
  every other input in that case must sit in a valid partition, and every
  gate before the one under test must pass (see the gate pipeline above).
- Valid partitions may be combined: one case can cover several valid
  partitions at once, as long as each valid partition appears in at least
  one case.
- Enumerated values (`01` enums, the zone catalogue in `06 §4`): treat each
  value whose documented behaviour differs as its own partition; values
  that behave identically share one.

### 2. Boundary value analysis (BVA)

- For every documented numeric, date or time threshold in scope (weight
  bands, altitude ceilings, window length and lead time, licence or
  registration expiry, the 2-hour cancellation deadline), apply **2-value
  BVA**: one case on the boundary value and one on its nearest neighbour
  on the other side, at the precision the doc or the UI input allows
  (e.g. the minute for `datetime-local` inputs).
- Use the doc's own comparison (`<`, `≤`, "more than", "at least") to say
  which side each value falls on. If the doc doesn't say whether the
  boundary is inclusive, or the precision is undocumented, don't guess:
  put the boundary under **Blocked** with the open question from `05` or
  the conflicting sections.
- Prefer `validate` ("Check before submitting") for gate boundaries, so
  the pair of cases needs no state change; time boundaries relative to
  "now" must state how the precondition fixes the clock or the offset.

### 3. State-transition testing

- Build the state table from «02 — Request Lifecycle»: the seven states
  and every event the UI exposes, as `02` names them (create, submit,
  cancel, the reviewer actions, …).
- **Cover every legal transition (0-switch coverage)** with at least one
  case that asserts the new state in the UI (`flight-request-detail-state`,
  the "My requests" filter, the reviewer queue).
- **Cover every illegal transition the UI can trigger**: a button still
  shown in the wrong state, a double click, a stale tab, back-and-resubmit.
  Expected result: the `409` state-transition error is reflected in the
  UI and the state is unchanged.
- Illegal pairs that no screen can trigger go to **Handed to API**, not
  into a UI case.
- Guarded transitions (e.g. `APPROVED → cancel` before the deadline) get
  both EP/BVA on the guard and a transition case.

### Coverage table before writing

Before writing any file, put a coverage table in the reply and work from
it:

| Technique | Item (partition / boundary / transition) | Doc ref | Outcome |
|---|---|---|---|
| EP | zone inactive (invalid) | `06 §4` | `E2E-OP-0NN` |
| BVA | cancel just over 2 h before `window_start` (legal side) | `02` ("Cancellation deadline") | `E2E-OP-0NN` |
| BVA | a boundary whose inclusivity no doc states | — | Blocked: <open question in `05`> |
| ST | `DRAFT → submit → UNDER_REVIEW` | `02` transition table | covered by `E2E-OP-001` |
| ST | `COMPLETED → cancel` (no UI action) | `02` transition table | Handed to API |

Every row ends as a new case ID, an existing case ID (search
`test-cases/` first and don't duplicate it), **Blocked** (with the open
question) or **Handed to API**. Then write one file per new case.

## Structuring a test case

For each scenario, write down before implementing:
- **Role(s)** — operator, reviewer, or both, and the handoff point if both.
- **Starting state** — what data/state must exist before the test acts
  (e.g. an operator with a registered pilot and aircraft; a request already
  in `UNDER_REVIEW`).
- **Action** — the UI interaction sequence, named by the `data-testid`s
  involved.
- **Expected outcome** — both the visible UI result and the underlying
  state/gate result it should correspond to (e.g. "shows `422` gate failure
  for `ZONE`, cites the zone-active rule_reference").
- **Why this scenario, not just "does it work"** — tie it back to a
  specific state-machine transition, gate, or documented edge case above,
  so the test's purpose survives even if the UI implementation changes.

## What NOT to test here

- API-level contract details (status codes, error body shape, headers,
  direct calls to `/api/v1`) — that's the separate API test-case skill's
  job. A UI test can assert the UI *reflects* a `422` or `409` correctly,
  but shouldn't re-verify the API contract itself.
- Anything requiring a `skypermit` code change to make testable — flag it
  back per this repo's `CLAUDE.md` instead of working around it (e.g. a
  missing `data-testid`).

## Test case template

Every test case gets a formal write-up, not just the informal fields
above. See `templates.md` in this skill's directory for the required
structure: **ID** (`E2E-<portal>-<seq>`), **Title**, **Doc ref** (the
specific Confluence page and section it traces to), **Role(s)**,
**Preconditions**, **Steps**, **Expected result**, and **Rationale**. Use
this format whenever writing a test case down — as a ticket, a design doc,
or a comment block above the eventual test code.

## Worked examples

See `examples.md` in this skill's directory for six fully worked test
cases in the `templates.md` format (legal transition, illegal re-submit,
gate failure via validate, the no-pre-filter contract, a cross-role
operator→reviewer flow, and the cancellation deadline boundary). Read it
when designing a new scenario for a pattern to follow, or when the
scenario at hand resembles one of the six.

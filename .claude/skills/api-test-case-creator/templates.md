# API test case template

The same fields, in the same order, as in `ui-test-case-creator/templates.md`.
Only what differs for API cases is described here. `scripts/lint-test-cases.mjs`
checks this format.

## Location and ID

- File: `test-cases/api/<module>/<ID>-<role-slug>-<summary-slug>.md`, for example
  `test-cases/api/time-window-gate/API-OP-001-operator-lead-time-5h59m-fails.md`.
  `api` is lower case.
- Module: `<gate>-gate` if the rule's gate fails in the case, `<gate>-pass` if it
  passes (`pilot`, `aircraft`, `zone`, `time-window`), otherwise a short name
  such as `cancellation`.
- ID: `API-OP-001` and up, in one sequence across `test-cases/api/`. Use
  `API-REV-…` only if every step after the setup is the reviewer's, and
  `API-X-…` for a cross-role flow. Continue from the highest number of the
  prefix. Never reuse or renumber an ID.

## Fields

- **Doc ref**: the `rule_reference` in backticks with the page it comes from, and
  the section of `03` for the endpoint or error.
- **Role(s)**: Operator, Reviewer, or Operator → Reviewer with the handoff point.
- **Preconditions**: the signed-in operator and its level, the pilot, the
  aircraft, with only the attributes that matter. They are created before step 1.
- **Steps**: numbered, one request each:
  - `` `METHOD /api/v1/<path>` ``;
  - **Auth**: `operator session`, `X-Reviewer-Id` or `none`, exactly one;
  - **Body**: JSON if there is one. `<name>` stands for an ID from a precondition
    or an earlier step; times are written relative to now. No passwords or
    tokens, no fixed dates.
- **Expected result**: one bullet per step, `` Step N: `<status>` ``, and:
  - a success status is marked **(openapi)**;
  - `422`: `` `failing_gate: <GATE>` ``, `` `rule_reference: <ref>` `` and a
    non-empty `message`;
  - `GET`: the `state` and any other field the docs promise.
- **Rationale**: starts with `BV — `, `EP — ` or `ST — `, then why the case
  exists. `postman-collection-builder` picks the chains by `ST`.

Never use a `data-testid` or describe a screen.

## Template

```markdown
# API-OP-<NNN>: <Title>

**Doc ref:** `Confluence SD1 «06 — Business Rules»` — `<rule_reference>`; `Confluence SD1 «03 — API Contract»` — "<heading>"

**Role(s):** Operator

**Preconditions:**
- Signed-in operator, level `L1`.
- Pilot `<pilot>` of this operator: <attributes>.
- Aircraft `<aircraft>` of this operator: <attributes>.

**Steps:**
1. `POST /api/v1/flight-requests`
   - Auth: operator session
   - Body: `{ … }`
2. `POST /api/v1/flight-requests/<request>/validate`, where `<request>` is the `id` from step 1
   - Auth: operator session
   - Body: none

**Expected result:**
- Step 1: `201` (openapi), `state` is `DRAFT`.
- Step 2: `422`, `failing_gate: <GATE>`, `rule_reference: <ref>`, `message` is a non-empty string.

**Rationale:** BV — <why this case, tied to the rule>
```

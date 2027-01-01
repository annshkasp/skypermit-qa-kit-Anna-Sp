---
name: api-test-case-creator
description: Use when designing, writing, extending or reviewing API test cases for one SkyPermit business rule (e.g. TSD-4 §2.1) in this QA kit — cases whose steps are HTTP requests to /api/v1 and whose expected results are status codes and, for 422, the failing_gate, rule_reference and message body. Derives boundary value and equivalence partitioning checks through POST /flight-requests/{id}/validate and state-transition chains of requests, traces every case to Confluence SD1, and writes one file per case under test-cases/api/<module>/. For UI/E2E cases that go through the screens and data-testid selectors, use ui-test-case-creator instead. Not for building a Postman collection (use postman-collection-builder), sending requests, or verifying an existing case against the docs (use the test-case-verifier agent).
argument-hint: "<one business rule: rule_reference or name, e.g. TSD-4 §2.1>"
allowed-tools: Read, Glob, Grep, mcp__atlassian__getConfluenceContent, mcp__atlassian__searchConfluence, Bash(node scripts/lint-test-cases.mjs*)
---

# API test case creator for SkyPermit

This skill writes **API test cases for one business rule at a time**. Every step
is an HTTP request to `/api/v1`. If a scenario is about what a screen shows, it
belongs to `ui-test-case-creator`: list it under **Handed to UI** in the reply.

**Input:** one rule, `$ARGUMENTS`: a `rule_reference` or a name that matches one
row of `06 §6`. `ZC-2026.1 §2` stands for two rules (weight band in `AIRCRAFT`,
altitude in `ZONE`). If the rule is missing, unclear or there are several, ask
which one and stop.

It sends no requests, and writes only to `test-cases/api/`.

## Sources

Read these Confluence pages in full first. Page ids and how to read them:
`CLAUDE.md`, "Requirements in Confluence". If the Atlassian tools fail, stop and
say so.

| What | Source |
|---|---|
| Endpoints, authorisation, error codes, `422` body | «03 — API Contract» |
| The rule, its threshold, gate and `rule_reference` | «06 — Business Rules», corrected by «07» (**07 governs**) |
| States and transitions | «02 — Request Lifecycle» |
| Field names, enums | «01 — Data Model» |
| What is still open | «05 — Open Questions — Canonical Status» |
| Success codes (`200`, `201`), the body of a successful `validate`, request body field names | `../skypermit/public/openapi.yaml` |

`03` doesn't name success codes or success bodies, so `openapi.yaml` is allowed
for those and nothing else. Mark each one **(openapi)** in the case. It is never
a source for a rule, an error code or a threshold: where it disagrees with
Confluence, Confluence wins and the difference goes into the reply.

The app code is never a source of expected results. Never read
`../skypermit/docs/`.

## Identity: one per request, never both

- **Operator**: session cookie. Every request that creates, submits or cancels.
  Never sends `X-Reviewer-Id`.
- **Reviewer**: `X-Reviewer-Id` header, no session. `approve` and `reject`.
- **None**: only when the case is about a missing identity.

Each step names exactly one. `GET` of a single entity and `validate` accept
either; use the operator unless the case is about the reviewer. In a cross-role
case, name the handoff point in **Role(s)**.

## The gate pipeline

`PILOT → AIRCRAFT → ZONE → TIME_WINDOW`, stopping at the first failure. To show
that gate X fails, everything checked before X must pass and only one condition
may be violated. Default valid data: pilot `R_BASIC` certified 30 days ago,
aircraft 800 g (`C0`), zone `DNI-OPN-1` (`OPEN`, `L1`, 120 m, no curfew), 50 m,
window of 60 minutes starting in 24 hours.

**Registration always creates an `L1` operator**, and no endpoint raises the
level. So with an operator created through the API:

- in a `CONTROLLED` or `RESTRICTED` zone, `ZONE` always fails with `OH-1 §4`,
  and `TIME_WINDOW` is never reached. Curfew cases (`A-7 §1`, `ZC-2026.1 §3`)
  need an existing `L2`/`L3` operator: write it in **Preconditions** and list
  the case under **Needs a prepared account** in the reply;
- to show that `PILOT` or `AIRCRAFT` passes in such a zone, expect the next
  failure: `failing_gate: ZONE`, `OH-1 §4`. Say so in **Rationale**.

## Techniques

### BV and EP: separate checks through `validate`

One value per case, in two requests: create the flight request, then
`POST /flight-requests/{id}/validate`. `validate` never changes state.

- **BV**: 2-value analysis for every threshold of the rule: the last value that
  passes and the first that fails, at the precision of the field. Take the side
  from the doc's own wording (`≤`, "inclusive", "more than").
- **EP**: one value from inside each partition, away from the boundaries. One
  invalid partition per case. Enum values that behave the same share a
  partition. If a BV case already represents a partition and a middle value
  would add nothing, mark the row as covered by it.

**Time boundaries move while the request travels.** Write times relative to the
moment of the request, never as fixed dates:

| Rule | Passes | Fails | Why |
|---|---|---|---|
| lead time ≥ 6 h | now + 6 h 1 min | now + 5 h 59 min | exactly 6 h is already less when it arrives |
| booking ≤ 60 days | now + 60 days | now + 60 days 1 min 30 s | time only brings the start closer; the extra 30 s covers the delay |
| duration 15–240 min | 15 and 240 min | 14 and 241 min | doesn't depend on now |

A value that can't be tested exactly is named in **Rationale**.
Certification (`OH-1 §2.3`): `06 §2` says that one day past the 18-month mark is
not current. It doesn't state the mark day itself, so don't assert it.

### ST: one chain of requests per case

State transitions are checked end to end, in one case with one ID, because each
request depends on the state left by the previous one. For a gate rule:

1. create → `DRAFT`
2. `validate` → `422`
3. `GET` → still `DRAFT`
4. `submit` → `422`, same `failing_gate` and `rule_reference`
5. `GET` → `REJECTED`, `failing_gate` and `rejection_reason` filled in
6. `submit` again → `409`
7. `GET` → still `REJECTED`

Write one such chain per rule, with a value from inside the invalid partition,
not on a boundary. Add a chain that passes (`submit` → `UNDER_REVIEW`) only if
no existing API case covers that transition. For a rule about a transition
itself (the cancellation deadline, `TSD-4 §6`), build the chain from the
transition table in `02`.

**ST chains become the Postman collection**
(`postman-collection-builder`), so a chain must run unattended: no manual steps,
no waiting, and every value is either given, computed from now, or taken from an
earlier response. BV and EP cases stay out of the collection by default.

## Blocked: don't guess

Put the item under **Blocked**, with the page and section, and write no case for
it if the docs are silent, open or contradictory. Known today; check whether
they still hold:

- **Overlap** (`TSD-4 §5`): `03` describes a scheduling conflict between
  requests as `409`, `06 §6` gives it a `TIME_WINDOW` `rule_reference`, which
  means `422`.
- **Inactive zone** (`ZC-2026.1 §4`): the citation is open (`05` row 5), and
  every zone in `06 §4` is active.
- **Suspended operator**: status and body are open (`05` row 4).
- **Aircraft above 30,000 g** (`OH-1 §3`): `06 §3` says `422`, but no gate fits,
  while `03` says every `422` names a gate.

`03` gives no body for `404` and no field names for `400`, `401`, `403` and
`409`: assert the status only, and prove the unchanged state with a `GET`. Never
assert the wording of `message`.

## Procedure

1. Read the sources. Write down the rule in one sentence with its threshold,
   gate and `rule_reference`.
2. Search `test-cases/api/` for cases of this rule, and for the highest ID of the
   prefix. Don't duplicate a case.
3. Put the coverage table in the reply before writing any file:

   | Technique | Item | Doc ref | Outcome |
   |---|---|---|---|
   | BV | starts in 5 h 59 min (fails) | `06 §1.4` | `API-OP-0NN` |
   | EP | starts in 24 h (valid) | `06 §1.4` | covered by `API-OP-0NN` |
   | ST | `DRAFT → submit → REJECTED`, then `submit` → 409 | `02` transition table | `API-OP-0NN` |
   | BV | exactly 6 h | `06 §1.4` | Not testable over HTTP |

   Every row ends as a new ID, an existing ID, **Blocked**, **Handed to UI** or
   **Not testable over HTTP**.
4. Write one file per new case, in the format of [templates.md](templates.md).
   Worked examples: [examples.md](examples.md).
5. Run `node scripts/lint-test-cases.mjs <files>` and fix format errors. Don't
   change a correct expected result to satisfy the linter.
6. Reply with the table, the files, **Blocked**, **Needs a prepared account** and
   **Handed to UI**. Don't run the verifier, build a collection or upload
   anything: those are separate requests.

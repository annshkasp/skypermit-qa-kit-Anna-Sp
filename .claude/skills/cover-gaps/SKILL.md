---
name: cover-gaps
description: Finds SkyPermit gate rules (rule_reference values from 06-business-rules.md §6, corrected by 07-clarifications.md) that have no E2E test case under test-cases/, then writes one test case per uncovered rule and keeps it only after the test-case-verifier agent returns MATCH. Run only when the user invokes /cover-gaps or explicitly asks to close rule-coverage gaps.
argument-hint: "[gate: PILOT | AIRCRAFT | ZONE | TIME_WINDOW] (optional, default: all gates)"
disable-model-invocation: true
---

# cover-gaps: close gate-rule coverage gaps with verified test cases

Invoking this skill **is** the user's explicit request to run
`test-case-verifier` on the cases it creates (see `CLAUDE.md`, "How the work
is done").

The hard rule in `CLAUDE.md` still applies: never write anything under
`../skypermit`. All output goes into `test-cases/` in this repository.

## Who does what

| Step | Done by | Model |
|---|---|---|
| 1. Find uncovered rules | `scripts/uncovered-rules.mjs` | none (script) |
| 2. Plan: IDs, paths, confirmation | you (main session) | session model |
| 3. Write one case per rule | one `general-purpose` subagent per rule, using skill `ui-test-case-creator` | `sonnet` |
| 4. Quality check 1: format | `scripts/lint-test-cases.mjs` | none (script) |
| 5. Quality check 2: content | `test-case-verifier`, one run per case | `opus` |
| 6. One fix round | the writer subagent (via SendMessage), then the verifier again | `sonnet`, then `opus` |
| 7. Quality check 3: coverage | `scripts/uncovered-rules.mjs --strict` | none (script) |
| 8. Report | you | session model |

Use a stronger model to verify than to write, so the two don't share the
same blind spots.

## Gate folders

| Gate | Folder |
|---|---|
| `PILOT` | `test-cases/UI/pilot-gate/` |
| `AIRCRAFT` | `test-cases/UI/aircraft-gate/` |
| `ZONE` | `test-cases/UI/zone-gate/` |
| `TIME_WINDOW` | `test-cases/UI/time-window-gate/` |

## Step 1: find uncovered rules (script, no model)

Run the scripts from the `skypermit-qa-kit` root (they resolve their own
paths, so an absolute script path works from anywhere too):

```
node scripts/uncovered-rules.mjs --json
```

The script reads `06-business-rules.md` §6, applies `07-clarifications.md`
(07 governs; from local `../skypermit/docs`, the documented exception in
`CLAUDE.md`), marks rules whose citation is still Open in `05` as
`blocked`, and compares the result with the **Doc ref** and **Expected
result** of every case under `test-cases/`. Don't redo this comparison
yourself and don't add or drop rules by judgment. If the script prints
`warnings`, or exits with code 2, stop and show them to the user.

If the user passed a gate as the argument, keep only that gate's rules.

## Step 2: plan and confirm

1. Show the user the uncovered rules grouped by gate (the Markdown form,
   `node scripts/uncovered-rules.mjs`, is fine), plus the blocked rules and
   why they are blocked.
2. Assign IDs up front, starting at `next_ids.OP` and counting up, in gate
   order `PILOT → AIRCRAFT → ZONE → TIME_WINDOW`. Every gate rule is
   exercised by the operator through validate/submit, so the prefix is
   `OP`. Pre-assigning IDs stops parallel writers from taking the same
   number.
3. Ask the user to confirm before writing anything (AskUserQuestion: "Write
   N test cases?"). Stop if they decline.

Blocked rules get no test case. They go straight to **Blocked** in the
final report.

## Step 3: write one case per rule (subagents, `sonnet`)

Spawn one `general-purpose` agent per uncovered rule with `model: "sonnet"`,
all in a single message so they run in parallel. Use this brief, filling in
the angle-bracket values:

> Write exactly one SkyPermit E2E test case, file
> `test-cases/UI/<gate-folder>/<ID>-operator-<summary-slug>.md` in
> `D:\Education\ISTQB\TestGenAI\Workshop\skypermit-qa-kit`. ID: `<ID>`
> (already reserved, don't pick another). Rule to cover: gate `<GATE>`,
> condition "<condition>", `rule_reference` `<rule_reference>`.
>
> 1. Load skill `ui-test-case-creator` and follow it. Read its `templates.md`
>    and `examples.md`, and `CLAUDE.md` "Test case conventions".
> 2. Read Confluence pages (space `SD1`, ids in `CLAUDE.md` "Requirements in
>    Confluence", via `mcp__atlassian__getConfluenceContent` with `detail: "full"`): «04 — Frontend
>    Scope» in full, the rule's section in «06 — Business Rules», and pages
>    05 and 07. `07` overrides `06`.
> 3. The scenario: this one rule makes `<GATE>` fail. Every gate before
>    `<GATE>` in `PILOT → AIRCRAFT → ZONE → TIME_WINDOW` must pass, and the
>    other conditions of `<GATE>` itself must hold too, so that this rule
>    is the first and only failure. Use the zone catalogue in `06 §4` and
>    seed data from `../skypermit/supabase/seed.sql` to choose pilot,
>    aircraft, zone, altitude and window values. Say why each earlier gate
>    passes in Preconditions.
> 4. Prefer "Check before submitting" (validate) over submit, since this is
>    a pure gate-logic case.
> 5. **Doc ref** must contain the exact `rule_reference` in backticks, e.g.
>    `` `Confluence SD1 «06 — Business Rules»` — `OH-1 §2.3` (§1.1, §6) ``.
>    **Expected result** must state that `<GATE>` is the failing gate, as
>    `` `flight-request-gate-result-<GATE>` has `data-gate-status="FAIL"` ``
>    plus "Underlying validate result: failing gate is `<GATE>`, citing
>    `<rule_reference>`". Don't assert that the gate card shows the
>    `rule_reference` or message as text: `04` promises only pass/fail for
>    "Check before submitting", so list that under **Not asserted**.
> 6. Bind steps only to `data-testid` values. Check that they exist in
>    `../skypermit/app/**`. If one is missing, still
>    use the value the spec implies and list it as a product defect.
> 7. `../skypermit` is read-only. Write only this one file.
> 8. If the docs are silent or contradictory on something the case needs,
>    don't guess: leave the file unwritten and report it as Blocked, naming
>    the open question in `05` or the conflicting sections.
>
> Reply with: the file path (or "not written"), a one-line scenario
> summary, and any Blocked items or missing `data-testid` values.

Keep each agent's ID: you need it for the fix round in step 6.

## Step 4: quality check 1, format (script, no model)

```
node scripts/lint-test-cases.mjs <every new file>
```

For a file that fails, send the lint output to its writer (SendMessage)
and ask for a fix, then lint again. A file that still fails after one fix
is deleted, and its rule goes to **Blocked** with the lint errors as the
reason. Only files that pass lint go on to step 5.

## Step 5: quality check 2, content (`test-case-verifier`, `opus`)

Run `test-case-verifier` once per new case with `model: "opus"`, all in one
message so they run in parallel. Prompt: `Verify <ID>.` The verifier is
read-only and returns its report as text.

Act on the **Conclusion** line:

- **MATCH**: keep the case.
- **NOT MATCH**: go to step 6.
- **ABSENT IN DOCS**: don't try to fix it, since the gap is in the docs.
  Delete the file and put the rule in **Blocked**, quoting the verifier's
  "Open questions" section.

"Possible product defects (code ≠ docs)" never changes the outcome. Pass
them on to the user in the report.

## Step 6: one fix round

Send the verifier's report to the case's writer (SendMessage) and ask it to
fix only the NOT MATCH items. Then lint again (step 4) and verify again
(step 5). If it is still not MATCH, delete the file and put the rule in
**Blocked** with the verifier's NOT MATCH items as the reason. Never run a
second fix round, and never edit a case yourself to make it pass.

The ID of a deleted case is not reused (`CLAUDE.md`: never reuse an ID).

## Step 7: quality check 3, coverage (script, no model)

```
node scripts/uncovered-rules.mjs --strict
node scripts/lint-test-cases.mjs
```

Every rule should now be covered, except the ones in **Blocked**. If the
coverage script still lists a rule as uncovered even though its case got
MATCH, the case's **Doc ref** doesn't contain the `rule_reference`, or its
**Expected result** doesn't state the failing gate in one of the forms the
script matches (see `ui-test-case-creator/templates.md`, "Gate cases"). Treat that as a
lint failure (step 4) and fix it.

## Step 8: report (in the reply, not a file)

```
## Added (<n>)
| ID | Gate | rule_reference | File | Verifier |
|---|---|---|---|---|

## Blocked (<n>)
- `<rule_reference>` (<GATE>): <reason: open question in 05 / conflicting sections / verifier findings>

## Possible product defects
- <from verifier reports and writers: missing data-testid values, code ≠ docs>

## Coverage
<output of `node scripts/uncovered-rules.mjs`>
```

Don't commit. Tell the user the files are ready to review.

# SkyPermit QA kit

This repository is the QA kit for the **SkyPermit** project. Claude uses it to generate testware (test plans, test cases and checklists) from the SkyPermit specification docs, and to verify test cases against those docs and the code. This repo contains no application code.

- **System under test:** `../skypermit` (`D:\Education\ISTQB\TestGenAI\Workshop\skypermit`), a Next.js + Supabase app with Vitest tests. It is **read-only** (see the hard rule below).
- **Source of truth for requirements:** Confluence, space **SkyPermit Docs** (`SD1`), pages `01`–`08` (see "Requirements in Confluence" below). `../skypermit/docs/` is not read for requirements; the one exception is `scripts/uncovered-rules.mjs`.
- **Source of truth for `data-testid` values:** the app code, `../skypermit/app/**` and `../skypermit/components/**`.

## Read before writing testware

Read these in order. Start with the app's own entry point, then the Confluence pages:

1. `../skypermit/CLAUDE.md`: entry point for the app: stack, gate implementation status, conventions. Read it for those only. Its line 3 and its "Read in this order" section tell you to read the local `docs/` files next; don't. Every `docs/NN-….md` it mentions is a local copy of the Confluence page with the same number NN (file names can differ from page titles, e.g. `02-state-machine.md` is «02 — Request Lifecycle»), so read that Confluence page instead.
2. «01 — Data Model»: the seven entities, their fields, enums, derived values and time handling.
3. «02 — Request Lifecycle»: the seven flight-request states and the legal transitions. Any other transition must return `409`.
4. «03 — API Contract»: all endpoints under `/api/v1`, authentication and authorisation, error semantics (including the `422` body: `failing_gate`, `rule_reference`, `message`) and the gate pipeline shared by `submit` and `validate`.
5. «04 — Frontend Scope»: the operator portal and reviewer queue, and the **`data-testid` contract**. Every interactive element has a stable `data-testid`, which is the primary hook for UI/E2E tests.
6. «05 — Open Questions — Canonical Status»: the **canonical status** of every open or resolved question. Check it before treating any behavior as known.
7. «06 — Business Rules»: the gate logic (`PILOT`, `AIRCRAFT`, `ZONE`, `TIME_WINDOW`), thresholds, zone catalogue, cancellation deadline and `rule_reference` values.
8. «07 — Clarifications — Answers From the Business Rules Owner»: answers from the business rules owner. Where it conflicts with `06`, **`07` governs**.
9. «08 — UML Diagrams»: Mermaid diagrams (shown as code blocks) generated from `01` and `02`. Use it for orientation only; cite `01`/`02` instead.

**Doc precedence:** `05` is the canonical open/resolved status; `07` overrides `06`; the specific docs (`01`–`04`) beat the diagrams in `08`.

### Requirements in Confluence

Site `skypermit-anna.atlassian.net`, cloudId `ed84ef7a-f3aa-40de-9fa1-e290b0dfcad1`, space **SkyPermit Docs**, key `SD1`, space id `786436`. Read through the project `atlassian` MCP server (not the claude.ai Atlassian connector) with `getConfluenceContent` (by page id: `contentId`, `content_format: "markdown"`, `detail: "full"`; the default `detail` returns only a summary) and `searchConfluence` (CQL, e.g. `space = SD1 AND type = page` to list the pages). Jira tickets may call the space "SkyPermit" and page titles may differ in case; they are the same pages.

| # | Page title | Page id |
|---|---|---|
| 01 | 01 — Data Model | 524307 |
| 02 | 02 — Request Lifecycle | 950273 |
| 03 | 03 — API Contract | 983041 |
| 04 | 04 — Frontend Scope | 1015809 |
| 05 | 05 — Open Questions — Canonical Status | 1048577 |
| 06 | 06 — Business Rules | 950295 |
| 07 | 07 — Clarifications — Answers From the Business Rules Owner | 884738 |
| 08 | 08 — UML Diagrams | 1081345 |

If the Atlassian tools are unavailable, stop and say so. Don't fall back to `../skypermit/docs` silently.

**Exception: `scripts/uncovered-rules.mjs` reads local files.** A Node script can't call MCP, so it still reads `../skypermit/docs/06-business-rules.md` §6 and `07-clarifications.md`. Its rule list is only as current as that local copy. If pages 06 or 07 in Confluence change, the script's output lags until the local docs are updated, which must happen in `skypermit`, never here.

## Key facts worth not re-deriving

- Gates evaluate in a fixed order, `PILOT → AIRCRAFT → ZONE → TIME_WINDOW`, and stop at the first failure. A `422` always names the *first* failing gate, not every failing gate.
- The weight-band check fails the `AIRCRAFT` gate, not `ZONE` (`07 §1`).
- `POST /api/v1/flight-requests/{id}/validate` runs the same gate pipeline as `submit` but never changes state, so tests can call it repeatedly as a read-only probe of gate outcomes.
- Operators authenticate via real Supabase Auth (session cookie). Reviewers are identified by a static `X-Reviewer-Id` header, not a login. A test acting as reviewer never needs a session, and a test acting as operator never sends `X-Reviewer-Id`.
- `data-testid` values are a stable contract. Look them up in the code (`../skypermit/app`, `../skypermit/components`), not in Confluence. If a selector seems to be missing in the running app, report it as a bug against `skypermit`; don't fall back to text or CSS selectors.
- The operator portal's pickers (pilot, aircraft, zone) are deliberately **not** pre-filtered by business rules. A test can select an invalid combination and must expect the failure at validate/submit time, not at selection time.

## Traceability and open questions

- Every generated artifact must trace back to the doc and section it came from (for example `03 §Error semantics`). Do not invent behavior.
- If the docs are silent, ambiguous or contradict each other, don't guess an expected result. Raise it as an open question instead:
  - in a test plan, in its **Open questions** section;
  - for test cases, in the reply under **Blocked**, naming the open question in `05` or the conflicting doc sections.
- Never add open questions to the `skypermit` docs themselves.

## HARD RULE: `../skypermit` is read-only

- **Never** create, edit, move, rename or delete any file under `D:\Education\ISTQB\TestGenAI\Workshop\skypermit`.
- **Never** run commands there that change state: no `git` commits, checkouts, stashes or resets, no `npm install` or builds, no migrations, no formatters, no generators.
- Reading, searching and listing files there is allowed.
- All output goes into this repository (`skypermit-qa-kit`).

`.claude/settings.json` enforces this: it grants read access to `../skypermit`, denies `Edit` there (which also covers `Write` and `NotebookEdit`), and denies `git -C` against it. Keep the paths in `settings.json`, the skills and the agent in sync with this file if the app moves, and keep the Confluence page ids in sync if pages are recreated.

## How the work is done

| Task | Use |
|---|---|
| Take a UI Jira story to approved test cases and a run in Testomat.io | skill `story-to-tests` (`/story-to-tests <KEY>`; stops twice for the user's answer; UI stories only) |
| Test plan, test strategy, scope, risks, entry/exit criteria | skill `one-page-test-plan` → `test-plan/` |
| Design, write, add or extend E2E/UI test cases | skill `ui-test-case-creator` → `test-cases/UI/<module>/` |
| Design, write, add or extend API test cases for one business rule | skill `api-test-case-creator` → `test-cases/api/<module>/` |
| Verify a test case against the docs and the code | agent `test-case-verifier` (runs on `opus`) |
| Find gate rules without test cases and close them with verified cases | skill `cover-gaps` (`/cover-gaps`) → `test-cases/UI/<gate>-gate/` |
| List gate rules without UI test cases, grouped by gate | `node scripts/uncovered-rules.mjs` (no model; ignores API cases; reads local `../skypermit/docs`, see the exception above) |
| Check test case file format | `node scripts/lint-test-cases.mjs [files]` (no model) |
| Trace a Jira story's acceptance criteria to Confluence: covered / contradicts / not described | skill `skypermit-story-doc-check` (input: JSON from `skypermit-jira-intake`; doesn't read Jira; read-only, reply only) |
| Parse a Jira issue into JSON: key, title, check_type (from `ui`/`api` label), ACs, Confluence link | skill `skypermit-jira-intake` (input: issue key; read-only, reply only) |
| Check whether a story's ACs are implemented in `../skypermit` (gate, endpoint, screen, `data-testid`) | agent `implementation-check` (input: JSON from `skypermit-jira-intake` in the prompt; Read/Grep/Glob only) |
| Anything in Testomat.io: upload cases, create a run, report results and close the run | skill `testomat-sync` (`upsert` / `run` / `report`; shared by the UI and API orchestrators, which never call `mcp__testomatio__*` themselves) |
| Build a Postman collection and environment from API test case files (by default only `ST` chains) and `../skypermit/public/openapi.yaml` | skill `postman-collection-builder` (create only: never changes existing collections, never runs anything; returns requests and assertions for review) |
| Run a Postman collection and get passed/failed/skipped per case for `testomat-sync` `report` | skill `postman-cli-run` (only after the user says «запускай»; redacted logs in `api-automation/runs/`; fixes nothing), through `scripts/run-postman-collection.mjs`; never `postman collection run` directly |

- Run `test-case-verifier` **only when the user asks** to verify, validate or check a test case. Don't run it automatically after generating test cases. Exceptions: invoking `/cover-gaps` is that request for the cases it creates, and invoking `/story-to-tests` is that request for the story's cases, new and existing.
- The verifier checks one test case per run (give it the ID, e.g. `E2E-OP-004`) and is read-only. Its report goes into the reply, not into a file. For several cases, run one verifier per case.

## Directory structure

```
skypermit-qa-kit/
├── CLAUDE.md                  # this file
├── README.md                  # UTF-16 LE, see Repository notes
├── test-plan/                 # one-page test plans (skill: one-page-test-plan)
│   ├── test-plan.md
│   └── test-plan-data-model.md
├── test-cases/                # one file per case
│   ├── api/                   # API cases by module, API-OP-001 … (skill: api-test-case-creator)
│   └── UI/                    # UI/E2E cases (skill: ui-test-case-creator)
│       ├── auth/              # operator registration (E2E-OP-001 … E2E-OP-007)
│       ├── pilot-gate/        # one case per gate rule (skill: cover-gaps)
│       ├── aircraft-gate/
│       ├── zone-gate/
│       └── time-window-gate/
├── api-automation/runs/       # redacted run logs, not in git (skill: postman-cli-run)
├── scripts/                   # Node, no dependencies; read-only except run-postman-collection.mjs
│   ├── uncovered-rules.mjs    # 06 §6 rule_references (+07) not covered by test-cases/, by gate
│   ├── run-postman-collection.mjs # check / run a collection, redact, results per case
│   └── lint-test-cases.mjs    # format check for test case files
└── .claude/
    ├── settings.json          # permissions: read-only access to ../skypermit, Confluence read tools, no web access
    ├── agents/
    │   ├── implementation-check.md # story ACs (intake JSON) → implemented / partial / not_found in code
    │   └── test-case-verifier.md
    └── skills/
        ├── story-to-tests/SKILL.md # UI Jira story → checks → verified cases → approval → Testomat.io run
        ├── cover-gaps/SKILL.md # find uncovered gate rules → write → lint → verify → report
        ├── api-test-case-creator/ # SKILL.md, templates.md, examples.md: BV/EP via validate, ST chains
        ├── ui-test-case-creator/
        │   ├── SKILL.md       # UI cases only: EP, BVA, state transition; selectors, auth, gate pipeline
        │   ├── templates.md   # test case fields and template
        │   └── examples.md    # worked examples
        ├── one-page-test-plan/SKILL.md
        ├── skypermit-jira-intake/SKILL.md     # Jira issue → JSON (key, title, check_type, ACs, link)
        ├── skypermit-story-doc-check/SKILL.md # Jira story ACs → where SD1 describes them
        ├── testomat-sync/SKILL.md     # Testomat.io: upsert cases, create run, report results
        ├── postman-cli-run/SKILL.md   # run a collection after «запускай» → results per case
        └── postman-collection-builder/        # API cases + openapi.yaml → new Postman collection + environment
            ├── SKILL.md
            └── templates.md   # pre-request and test scripts
```

### Test case conventions

API cases use the same fields as UI cases and differ as follows (source: `.claude/skills/api-test-case-creator/`):

- Location `test-cases/api/<module>/`, ID `API-OP-<NNN>` (`API-REV`, `API-X`), numbered separately from `E2E-…`.
- **Steps** are HTTP requests to `/api/v1` with one identity each (operator session or `X-Reviewer-Id`, never both). No `data-testid`.
- **Expected result** gives a status code per step and, for `422`, `failing_gate`, `rule_reference` and `message`. Confluence `03` doesn't name success codes, so `200`/`201` come from `../skypermit/public/openapi.yaml` and are marked `(openapi)`.
- **Rationale** starts with the technique: `BV — `, `EP — ` or `ST — `.

UI cases:

Source: `.claude/skills/ui-test-case-creator/` (`SKILL.md`, `templates.md`). If this section and the skill disagree, the skill governs.

- **Location:** one Markdown file per case at `test-cases/UI/<module>/<ID>-<role-slug>-<summary-slug>.md`, for example `test-cases/UI/auth/E2E-OP-001-operator-register-with-all-fields.md`.
- **ID:** `E2E-<portal>-<NNN>`. `OP` is the operator portal, `REV` the reviewer queue and `X` a cross-role flow. Numbering is per prefix across all of `test-cases/`, not per folder. Before writing, search `test-cases/` for the prefix and continue from the highest number. Never reuse or renumber an ID, even after a case is deleted.
- **Title:** `# <ID>: <Title>`. The title states the scenario, not the mechanics (for example "Illegal re-submit of an UNDER_REVIEW request", not "click submit twice").
- **Fields, in order:** Doc ref, Role(s), Preconditions, Steps, Expected result, Rationale.
  - **Doc ref:** written as `` `Confluence SD1 «<NN — page title>»` ``, for example `` `Confluence SD1 «06 — Business Rules»` — `OH-1 §2.3` ``. Cases written before the move keep `skypermit/docs/<file>.md`; both forms name the same document by its number, and the linter accepts both. Never `../skypermit/...`. Choose the anchor in this order: a `rule_reference` (for example `OH-1 §2.3`) for gate failures, then a numbered section, then a quoted heading.
  - **Role(s):** Operator, Reviewer, or Operator → Reviewer, naming the handoff point. The two identities never share one flow: the operator uses a session cookie, the reviewer uses `X-Reviewer-Id`.
  - **Preconditions:** the data and state that must exist first. Leave the field out entirely when nothing beyond a fresh page load is needed; don't write "None".
  - **Steps:** numbered, each naming the `data-testid` it acts on and any input value. Bind only to `data-testid`, never to text or CSS. If a selector is missing, report it as a bug against `skypermit`.
  - **Expected result:** both the visible UI outcome and the underlying state or gate result. Name the specific error (the gate and its `rule_reference`, or the `409` state-transition error), not just "shows an error".
  - **Rationale:** the state transition, gate or documented edge case the case exists for.
- **Scope:** E2E cases check that the UI reflects outcomes. They don't re-verify the API contract (status codes, error body shape).

## Repository notes

- Remote: `git@github-personal:annshkasp/skypermit-qa-kit-Anna-Sp.git`. `github-personal` is an SSH host alias from `~/.ssh/config` for the personal GitHub account. Default branch: `main`.
- Commit or push only when the user asks.
- Write all files as UTF-8. From PowerShell, pass `-Encoding utf8` so files don't end up as UTF-16.
- `README.md` is saved as UTF-16 LE with CRLF line endings, so `cat`, `grep` and most tools show it as spaced-out text. Convert it to UTF-8 before editing it.
- Environment: Windows, Git Bash and PowerShell. Node (v22) and `git` are available. `jq` is not installed, and `python` is only the Microsoft Store stub, so scripts can't rely on either.

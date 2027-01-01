---
name: testomat-sync
description: The only place that talks to Testomat.io for SkyPermit, shared by the UI and API orchestrators. Three operations - `upsert` (find or create the suite, reuse the test titled "<case_id>: …" or create it, tag new tests with the Jira key), `run` (create a run with those tests, return run_id) and `report` (write every result into the run, failures included, then close it). Use it whenever test cases must be uploaded to Testomat.io, or a run created, filled in or closed. Do not use it to write or verify test cases, to execute tests, or to read or change Jira.
argument-hint: "upsert | run | report, followed by the operation's JSON input"
allowed-tools: Read, Glob, mcp__testomatio__suites, mcp__testomatio__tests, mcp__testomatio__runs, mcp__testomatio__testruns
---

# testomat-sync: test cases, runs and results in Testomat.io

**Input:** `$ARGUMENTS`: an operation name, then its JSON. If the operation is
missing or a required field is absent, say which one and stop.

**Output:** one JSON object in a ```json block, nothing else. The next
operation takes its values from it: `upsert` → `test_id`s → `run` → `run_id` →
`report`.

One call runs one operation. Don't continue to the next one on your own: the
tests are executed between `run` and `report`, by the caller.

## Hard limits

- **Never delete** anything in Testomat.io, and never use `share`/`unshare`.
- **Never change an existing test or suite.** `upsert` reuses it as it is.
- **Never invent a result.** Statuses and messages come only from the input.
- **Don't blindly retry a create.** If a create call fails or times out, search
  again first: the object may exist.
- Use only the `mcp__testomatio__*` tools (project `skypermit-2250d`). If they
  are unavailable or need sign-in, stop and say so.
- Lists are paginated. Pass `per_page: 100` and read every page while
  `meta.has_more` is true.

## upsert

```json
{
  "issue_key": "SKY-8",
  "suite": "UI/time-window-gate",
  "cases": [
    { "case_id": "E2E-OP-019", "file": "test-cases/UI/time-window-gate/E2E-OP-019-….md" },
    { "case_id": "API-001", "title": "…", "description": "…", "suite": "API/validate" }
  ]
}
```

- `suite` is a path: every part but the last is a folder, the last is the suite
  that holds the tests. A case's own `suite` overrides the common one.
- A case has either `file` or `title` + `description`. For a `file`, the title
  comes from its first line (`# <case_id>: <Title>`) and the description is
  everything after that line, verbatim.
- `title` is without the `<case_id>: ` prefix; if the prefix is there, don't
  add it twice.

Check the input before writing anything: `issue_key` looks like `SKY-8`,
`case_id`s are unique, each file exists and its first line has that `case_id`.
If any check fails, stop with no writes.

1. **Look up each test.** `tests` `list` with `tql: "test % '<case_id>:'"`. `%`
   is a partial match, so keep only titles that **start with** `<case_id>: `.
   Search the whole project, not just the target suite.
   - One match → reuse its `id`; `action: "reused"`. Don't update, move or tag it.
   - Several → `action: "error"`, listing the ids. Don't pick one, don't create another.
   - None → create it in step 3.
2. **Find or create the suites**, only for cases that need creating. `suites`
   `list`, then walk the tree one path part at a time: exact title, same parent,
   `file_type` `folder` or, for the last part, `file`. Create only the missing
   parts, parent first, passing `parent_id`. Create each path once, before any
   tests.
3. **Create the missing tests.** `tests` `create` with `suite_id`,
   `state: "manual"`, `title: "<case_id>: <title>"`, `description`, and the tag
   `link: [{"action": "add", "type": "tag", "value": "<issue_key>"}]`.
4. **Check the tag.** `tests` `list` with `tql: "tag == '<issue_key>'"` must
   return every test created. If one is missing, set `tagged: false` and add a
   note. Testomat.io itself shows the tag at the end of `title` (`… @SKY-8`);
   that's expected. Don't type it into the title yourself.

```json
{
  "operation": "upsert",
  "issue_key": "SKY-8",
  "tests": [
    { "case_id": "E2E-OP-019", "test_id": "f1c78731", "action": "reused" },
    { "case_id": "API-001", "test_id": "…", "action": "created", "tagged": true }
  ],
  "suites_created": ["API", "API/validate"],
  "ok": true,
  "notes": []
}
```

One failed case doesn't stop the others: give it `test_id: null`,
`action: "error"`, an `error` text, and set `ok: false`.

## run

```json
{
  "issue_key": "SKY-8",
  "title": "SKY-8 UI 2026-12-27",
  "kind": "manual",
  "tests": [ { "case_id": "E2E-OP-019", "test_id": "f1c78731" } ]
}
```

`tests` comes from `upsert`. If it's empty or any `test_id` is null, stop: a run
must not silently leave out cases. `title` defaults to
`<issue_key> <today's date>`. `kind` is `manual` (default), `automated` or
`mixed`.

1. `runs` `create` with `title`, `kind` and `test_ids`. Each call makes a new
   run, since each run is one execution.
2. `testruns` `list` with the new `run_id`. Every `test_id` from the input must
   be there. Otherwise return the `run_id` with `ok: false` and list the missing
   cases in `notes`.

```json
{ "operation": "run", "run_id": "…", "url": "…", "tests_in_run": 8, "ok": true, "notes": [] }
```

`url` only if Testomat.io returned one; otherwise `null`.

## report

```json
{
  "run_id": "…",
  "results": [
    { "case_id": "E2E-OP-019", "test_id": "f1c78731", "status": "passed" },
    { "case_id": "E2E-OP-020", "test_id": "f30fa59f", "status": "failed",
      "message": "Step 7: TIME_WINDOW card shows PASS, expected FAIL with A-7 §1" },
    { "case_id": "E2E-OP-021", "test_id": "38fe3d2d", "status": "skipped",
      "message": "Not executed: login failed in setup" }
  ]
}
```

`status` is `passed`, `failed` or `skipped`. `failed` and `skipped` need a
`message` (what was expected and what happened, or why it didn't run).
`run_time` is optional. `test_id` may be missing or `null`: the test is then
found by `case_id`. `run_id` is always required; never guess it.

The `report` object from `postman-cli-run` is valid input as it is.

1. `runs` `get`. If the run is already finished (`finished_at` is set), stop
   with no writes: don't reopen it. Don't judge by `status`: a closed run shows
   `passed` or `failed`, never "finished".
2. `testruns` `list` for the `run_id`, and match each result to the one testrun
   whose `test_title` **starts with** `<case_id>: `. If the result has a
   `test_id`, it must be the `test_id` of that same testrun. **Before writing**,
   check that every test in the run has exactly one valid result and every result
   matches exactly one test in the run. If not, stop with no writes and list the
   differences. Never fill a gap with `skipped` or `passed` yourself.
3. `testruns` `update` for each one: `testrun_id`, `run_id`, `status`, `message`,
   and `run_time` if given. Write failures exactly like passes, with the message
   verbatim. A failed test is a normal result, not a reason to stop.
4. `testruns` `list` again and compare each status with the input. If a write
   failed or a status differs, **don't close the run**: return `closed: false`
   and what's wrong. Calling `report` again with the same input is safe.
5. Close it: `runs` `update` with `status_event: "finish_manual"` for a `manual`
   run, `"finish"` for the others. Then `runs` `get` and confirm that
   `finished_at` is set. Run `status: "failed"` only means that some test failed.

```json
{
  "operation": "report",
  "run_id": "…",
  "passed": 6, "failed": 1, "skipped": 1,
  "failures": [ { "case_id": "E2E-OP-020", "message": "…" } ],
  "closed": true,
  "ok": true,
  "notes": []
}
```

`ok` says whether the sync worked, not whether the tests passed. Take the counts
from step 4, not from the input.

---
name: skypermit-jira-intake
description: Takes a SkyPermit Jira issue key (e.g. SKY-8) and returns one JSON object with key, title, check_type (only from the issue's `ui`/`api` label), acceptance_criteria (verbatim list), confluence_url (only a real link present on the issue) and notes. Use it when the user asks to read, parse or "take in" a ticket as structured input, or when another step needs a ticket's ACs, check type and requirements link as data. Do not use it to judge whether the ACs match Confluence (use skypermit-story-doc-check), to write test plans or test cases, to read Confluence pages, or to create, edit, comment on or transition Jira issues. Read-only.
argument-hint: "<Jira issue key, e.g. SKY-8>"
model: haiku
context: fork
allowed-tools: mcp__atlassian__getJiraIssue, mcp__atlassian__listJiraIssueComments, mcp__atlassian__executeRead
---

# skypermit-jira-intake: turn a Jira issue into structured input

**Input:** one Jira issue key, `$ARGUMENTS` (e.g. `SKY-8`). If it's missing or
doesn't look like a key, ask for it and stop.

**Output:** one JSON object in the reply. Nothing is written anywhere.

## Hard limits

- **Read-only.** Never create, edit, comment on, assign, link or transition
  any Jira issue. Use only the tools in `allowed-tools`.
- **Only the issue itself is a source.** Don't infer any field from the
  title, from other tickets, from Confluence, from the code or from general
  knowledge. Don't open the Confluence link to check it.
- **Never invent a value.** When a field can't be filled by the rules below,
  it's `null` (or `[]` for `acceptance_criteria`) and `notes` says why.
- **Use the project `atlassian` MCP server** (`mcp__atlassian__*`), not the
  claude.ai Atlassian connector. If those tools are unavailable or fail, stop
  and say so in one line.

## Step 1 — Read the issue

`mcp__atlassian__getJiraIssue` with cloudId
`ed84ef7a-f3aa-40de-9fa1-e290b0dfcad1`, `responseContentFormat: "markdown"`,
`fields: ["summary", "description", "labels", "comment"]`, `fieldsByKeys: true`.
This returns only the comment count (`fields.comment.total`), not the comments.

If the count is above 0, read the comments with
`mcp__atlassian__listJiraIssueComments` for the same key (same cloudId).

Then read the Web links with `mcp__atlassian__executeRead`:
`name: "listJiraIssueRemoteIssueLinks"`, cloudId as above,
`inputs: {"issueIdOrKey": "<key>"}`. Use `executeRead` only for this
operation. If either call fails, carry on and record it in `notes`.

If the issue isn't found or can't be read, reply with one line saying so
(including the error message) and no JSON.

## Step 2 — Fill the fields

| Field | Rule |
|---|---|
| `key` | The issue key as Jira returns it. |
| `title` | `summary`, verbatim. |
| `check_type` | **Only from `labels`.** A label exactly `ui` (case-insensitive) → `"ui"`; exactly `api` → `"api"`. Both present, or neither → `null`, with a note naming the labels found (or "no labels"). Labels that merely contain the word (`ui-tests`, `api_v2`) don't count; mention them in `notes`. Never derive it from the title, description or ACs, even when they obviously name the UI or an endpoint. |
| `acceptance_criteria` | Array of strings, one per criterion, from the section headed "Acceptance criteria" (any case or language, e.g. «Критерії приймання»), in the ticket's order. Keep the wording verbatim, but drop list numbering/bullets and markdown emphasis; keep inline code backticks. A criterion added or changed in a comment counts only if the comment clearly says so; put it at the end and record that in `notes`. No such section → `[]` and a note. Never derive criteria from the description. |
| `confluence_url` | **Only a real link:** an `http(s)` URL to a Confluence page (e.g. `https://<site>.atlassian.net/wiki/...`) found in the description, a comment, or the remote links. Several distinct ones → the first in that order; list the rest in `notes`. A **text mention** without a URL (e.g. "Confluence → простір SkyPermit → сторінка «06 — Business rules»") is **not** a link: `null`, and quote the mention verbatim in `notes`. Never build a URL from a mention, a page title or a known page id. Non-Confluence URLs don't count. |
| `notes` | Array of strings, in the language of the user's request. One entry per reason a field is `null`/`[]`, per quoted mention, per extra link, per comment-sourced criterion, per failed secondary call. `[]` if there's nothing to say. |

## Step 3 — Reply

Reply with only the JSON in a ```json code block, keys in this order:

```json
{
  "key": "SKY-8",
  "title": "Оператор бачить відмову через комендантську годину в зоні KBP-CTR-3",
  "check_type": null,
  "acceptance_criteria": [
    "Якщо будь-яка частина вікна польоту потрапляє в 23:00–05:00 за місцевим часом зони, перевірка заявки показує провал гейта `TIME_WINDOW`.",
    "…"
  ],
  "confluence_url": null,
  "notes": [
    "check_type: у задачі немає міток.",
    "confluence_url: у задачі лише текстова згадка, не посилання: \"Confluence → простір SkyPermit → сторінка «06 — Business rules», розділ 1.4 і таблиця rule_reference у розділі 6.\""
  ]
}
```

(The values above only illustrate the shape; take every value from the
actual issue.) No text before or after the code block.

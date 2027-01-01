#!/usr/bin/env node
// lint-test-cases.mjs
//
// Checks the format of test case files against the conventions in CLAUDE.md
// ("Test case conventions") and the templates.md of the skills ui-test-case-creator
// (E2E-… in test-cases/UI/) and api-test-case-creator (API-… in test-cases/api/).
// It checks structure only; whether a case is *correct* is the job of the
// test-case-verifier agent.
//
// Read-only. No dependencies (Node >= 18).
//
// Usage:
//   node scripts/lint-test-cases.mjs                     lint every case under test-cases/
//   node scripts/lint-test-cases.mjs <file> [<file>...]  lint these files (IDs are still
//                                                        checked for duplicates across test-cases/)
// Exit code: 0 = no errors, 1 = errors found, 2 = usage problem.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const casesDir = resolve(repoRoot, 'test-cases');

// Required fields, in this order. Preconditions is optional (omitted when nothing is needed).
const FIELDS = ['Doc ref', 'Role(s)', 'Preconditions', 'Steps', 'Expected result', 'Rationale'];
const OPTIONAL = new Set(['Preconditions']);
const ROLES = /^(Operator|Reviewer|Operator → Reviewer|Reviewer → Operator)\b/;
const GATES = ['PILOT', 'AIRCRAFT', 'ZONE', 'TIME_WINDOW'];
const GATE_FOLDERS = { 'pilot-gate': 'PILOT', 'aircraft-gate': 'AIRCRAFT', 'zone-gate': 'ZONE', 'time-window-gate': 'TIME_WINDOW' };

// The gate(s) a case's Expected result says FAIL. Keep in sync with the same
// function in uncovered-rules.mjs.
const G = GATES.join('|');
const FAILING_GATE_PATTERNS = [
  new RegExp(`gate-result-(${G})\`?\\s+(?:has|shows)\\s+\`?data-gate-status="FAIL"`, 'g'),
  new RegExp(`failing[ _]gate\\s*(?:is\\s*|:\\s*)?\`?(${G})\\b`, 'gi'),
  new RegExp(`\`(${G})\`\\s+gate\\s+(?:is the failing gate|fails)`, 'g'),
];
const failingGates = (expected) => {
  const found = new Set();
  for (const re of FAILING_GATE_PATTERNS) for (const m of expected.matchAll(re)) found.add(m[1].toUpperCase());
  return found;
};

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : name.endsWith('.md') ? [p] : [];
  });
const rel = (p) => relative(repoRoot, p).replace(/\\/g, '/');
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

const all = existsSync(casesDir) ? walk(casesDir) : [];
const targets = process.argv.slice(2).length ? process.argv.slice(2).map((p) => resolve(p)) : all;
for (const t of targets) {
  if (!existsSync(t)) {
    console.error(`lint-test-cases: file not found: ${t}`);
    process.exit(2);
  }
}

// IDs across the whole of test-cases/ (numbering is per prefix, never reused).
const idOwners = new Map();
for (const p of all) {
  const id = (basename(p).match(/^((?:E2E|API)-[A-Z]+-\d+)-/) || [])[1];
  if (id) idOwners.set(id, [...(idOwners.get(id) || []), rel(p)]);
}

// Rules for API cases only: requests, one identity per request, a status per step.
const apiErrors = ({ docRef, steps, expected, rationale, text, folder }) => {
  const errors = [];
  if (docRef !== null && !/«03 — /.test(docRef)) errors.push('API case: Doc ref must also cite «03 — API Contract»');
  if (/data-testid|getByTestId/.test(text)) errors.push('API case must not use data-testid');
  if (/"(?:password|token|access_token)"\s*:\s*"(?![<{])/i.test(text)) errors.push('API case contains a literal password or token; use a placeholder');
  if (/\b20\d\d-\d\d-\d\d/.test(steps || '')) errors.push('Steps contain a fixed date; write times relative to now');

  const requests = (steps || '').split(/^(?=\d+\. )/m).filter((s) => /^\d+\. /.test(s));
  const numbers = requests.map((s) => Number(s.match(/^\d+/)[0]));
  requests.forEach((s, i) => {
    const n = numbers[i];
    if (n !== i + 1) errors.push(`step ${n}: steps must be numbered 1, 2, 3, …`);
    if (!/^\d+\. `(?:GET|POST|PUT|PATCH|DELETE) \/api\/v1\/[^`]+`/.test(s)) errors.push(`step ${n} must start with \`METHOD /api/v1/<path>\``);
    const auth = [...s.matchAll(/^\s+- Auth: (.+)$/gm)].map((m) => m[1]);
    if (auth.length !== 1) errors.push(`step ${n} must have exactly one "- Auth:" line`);
    else if (!/^(?:operator session|`?X-Reviewer-Id`?(?:: \S+)?|none)$/.test(auth[0].trim())) {
      errors.push(`step ${n}: Auth must be "operator session", "X-Reviewer-Id" or "none", never both`);
    }
  });

  const outcomes = new Map();
  for (const line of (expected || '').split(/^(?=- )/m)) {
    const m = line.match(/^- Step (\d+): `(\d{3})`/);
    if (!m) continue;
    const [n, status] = [Number(m[1]), m[2]];
    if (outcomes.has(n)) errors.push(`Expected result has step ${n} twice`);
    outcomes.set(n, status);
    if (!numbers.includes(n)) errors.push(`Expected result names step ${n}, which doesn't exist`);
    if (status[0] === '2' && !/\(openapi\)/.test(line)) errors.push(`step ${n}: success status must be marked (openapi)`);
    if (status === '422') {
      if (!new RegExp(`failing_gate: (?:${G})\\b`).test(line)) errors.push(`step ${n}: 422 needs \`failing_gate: <GATE>\``);
      const ref = (line.match(/`rule_reference: ([^`]+)`/) || [])[1];
      if (!ref) errors.push(`step ${n}: 422 needs \`rule_reference: <ref>\``);
      else if (docRef !== null && !docRef.includes(`\`${ref}\``) && !/-pass$/.test(folder || '')) errors.push(`step ${n}: rule_reference ${ref} is not in Doc ref`);
      if (!/`message`/.test(line)) errors.push(`step ${n}: 422 needs \`message\``);
    }
  }
  for (const n of numbers) if (!outcomes.has(n)) errors.push(`Expected result has no "- Step ${n}: \`<status>\`" line`);

  if (rationale !== null && !/^(?:BV|EP|ST) — \S/.test(rationale)) errors.push('Rationale must start with "BV — ", "EP — " or "ST — "');
  return errors;
};

let errorCount = 0;
for (const path of targets) {
  const errors = [];
  const text = read(path);
  const file = basename(path);
  const isApi = /^API-/.test(file) || /^test-cases\/api\//i.test(rel(path));
  const kind = isApi ? 'API' : 'E2E';
  const root = isApi ? 'api' : 'UI';

  // Location and file name: test-cases/<UI|api>/<module>/<ID>-<role-slug>-<summary-slug>.md
  const fileId = (file.match(new RegExp(`^(${kind}-(?:OP|REV|X)-\\d{3})-([a-z0-9]+(?:-[a-z0-9]+)+)\\.md$`)) || [])[1];
  if (!fileId) errors.push(`file name must be <ID>-<role-slug>-<summary-slug>.md with ID ${kind}-(OP|REV|X)-NNN, lowercase slugs`);
  if (!new RegExp(`^test-cases/${root}/[^/]+/[^/]+$`).test(rel(path))) errors.push(`file must sit at test-cases/${root}/<module>/`);
  if (fileId && (idOwners.get(fileId) || []).length > 1) {
    errors.push(`ID ${fileId} is used by more than one file: ${idOwners.get(fileId).join(', ')}`);
  }

  // Title: "# <ID>: <Title>" on the first line, ID equal to the file name's.
  const h1 = text.split('\n')[0].match(/^# ((?:E2E|API)-[A-Z]+-\d+): (.+)$/);
  if (!h1) errors.push('first line must be "# <ID>: <Title>"');
  else if (fileId && h1[1] !== fileId) errors.push(`title ID ${h1[1]} does not match file name ID ${fileId}`);

  // Fields present and in order.
  // A qualifier after a space is allowed, e.g. "**Expected result (both variants):**".
  const found = [...text.matchAll(/^\*\*([^*\n]+):\*\*/gm)].map((m) => ({
    name: m[1].replace(/\s+\(.*\)$/, ''),
    label: m[0],
    index: m.index,
  }));
  const names = found.map((f) => f.name);
  for (const f of FIELDS) {
    if (!OPTIONAL.has(f) && !names.includes(f)) errors.push(`missing field **${f}:**`);
  }
  const order = names.filter((n) => FIELDS.includes(n));
  const expectedOrder = FIELDS.filter((f) => order.includes(f));
  if (order.join('|') !== expectedOrder.join('|')) {
    errors.push(`fields out of order: ${order.join(', ')} (expected ${expectedOrder.join(', ')})`);
  }
  const body = (name) => {
    const i = found.findIndex((f) => f.name === name);
    if (i < 0) return null;
    const start = found[i].index + found[i].label.length;
    const end = i + 1 < found.length ? found[i + 1].index : text.length;
    return text.slice(start, end).trim();
  };

  const docRef = body('Doc ref');
  if (docRef !== null) {
    const CONFLUENCE = /Confluence SD1 «0[1-8] — [^»]+»/;
    const LEGACY = /skypermit\/docs\/\d{2}-[a-z0-9-]+\.md/;
    if (!CONFLUENCE.test(docRef) && !LEGACY.test(docRef)) errors.push('Doc ref must cite a Confluence page: Confluence SD1 «NN — <title>» (legacy: skypermit/docs/<file>.md)');
    if (/\.\.\/skypermit/.test(docRef)) errors.push('Doc ref must use skypermit/docs/..., never ../skypermit/...');
    const cites08 = /08-uml-diagrams|«08 — /.test(docRef);
    const citesOther = /0[1-7]-[a-z-]+\.md|«0[1-7] — /.test(docRef);
    if (cites08 && !citesOther) errors.push('Doc ref cites only page 08 (UML diagrams); cite 01/02 instead');
  }

  const roles = body('Role(s)');
  if (roles !== null && !ROLES.test(roles)) errors.push('Role(s) must be Operator, Reviewer, or Operator → Reviewer');

  const pre = body('Preconditions');
  if (pre !== null && /^(none|n\/a|-)\.?$/i.test(pre)) errors.push('Preconditions says "None": leave the field out instead');

  const steps = body('Steps');
  if (steps !== null) {
    const numbered = steps.split('\n').filter((l) => /^\d+\. /.test(l));
    if (numbered.length === 0) errors.push('Steps must be a numbered list');
    for (const l of numbered) {
      if (/\b(getByText|getByRole|xpath|querySelector|css selector)\b/i.test(l)) {
        errors.push(`step binds to text/CSS, not data-testid: "${l.slice(0, 60)}"`);
      }
    }
  }

  if (isApi) errors.push(...apiErrors({ docRef, steps, expected: body('Expected result'), rationale: body('Rationale'), text, folder: rel(path).split('/')[2] }));

  // Cases in a gate folder must name that gate and a rule_reference.
  const folder = rel(path).split('/')[2];
  const gate = GATE_FOLDERS[folder];
  const expected = body('Expected result');
  if (gate && expected !== null) {
    const failing = failingGates(expected);
    if (!failing.has(gate)) {
      errors.push(`case is in ${folder}/ but Expected result doesn't say ${gate} fails (e.g. \`flight-request-gate-result-${gate}\` has \`data-gate-status="FAIL"\`, or "failing gate is \`${gate}\`")`);
    }
    const otherGates = [...failing].filter((g) => g !== gate);
    if (otherGates.length) errors.push(`Expected result reports a different failing gate: ${otherGates.join(', ')}`);
    if (docRef !== null && !/`[A-Z]+-[\d.]+ §[\d.]+`|`A-7 §\d+`/.test(docRef)) {
      errors.push('gate case: Doc ref must include the rule_reference in backticks, e.g. `OH-1 §2.3`');
    }
  }

  if (errors.length) {
    errorCount += errors.length;
    console.log(`FAIL ${rel(path)}`);
    for (const e of errors) console.log(`  - ${e}`);
  } else {
    console.log(`ok   ${rel(path)}`);
  }
}

console.log(`\n${targets.length} file(s), ${errorCount} error(s)`);
process.exit(errorCount ? 1 : 0);

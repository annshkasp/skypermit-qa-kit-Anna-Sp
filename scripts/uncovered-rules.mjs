#!/usr/bin/env node
// uncovered-rules.mjs
//
// Lists SkyPermit gate rules (rule_reference values) that no UI test case under
// test-cases/ covers yet, grouped by gate. API cases (API-…) are ignored: they
// don't close a gap in the UI cases that the cover-gaps skill fills.
//
// Rule list:  skypermit/docs/06-business-rules.md §6 ("rule_reference values"),
//             corrected by skypermit/docs/07-clarifications.md (07 governs over 06).
// Coverage:   a test case covers a rule when its **Doc ref** contains the exact
//             rule_reference AND its **Expected result** says the rule's gate is
//             the one that FAILS. Merely mentioning a gate (e.g. "ZONE is not
//             evaluated", "AIRCRAFT passes") doesn't count. The gate check is
//             needed because `ZC-2026.1 §2` is shared by AIRCRAFT (weight band)
//             and ZONE (altitude).
//
// Read-only: never writes anything. No dependencies (Node >= 18).
//
// Usage:
//   node scripts/uncovered-rules.mjs            Markdown report
//   node scripts/uncovered-rules.mjs --json     JSON (for the cover-gaps skill)
//   node scripts/uncovered-rules.mjs --strict   exit 1 if any rule is uncovered and not blocked
//   --docs <dir>   override the docs folder   (default: ../skypermit/docs)
//   --cases <dir>  override the cases folder  (default: ./test-cases)

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATES = ['PILOT', 'AIRCRAFT', 'ZONE', 'TIME_WINDOW'];
const ID_RE = /^E2E-(OP|REV|X)-(\d{3,})\b/;

// Corrections from 07-clarifications.md. Each one is applied to the 06 §6 table
// and only if its `evidence` text is still found in 07, so the script notices
// when 07 changes.
const OVERRIDES_FROM_07 = [
  {
    match: /weight band/i,
    gate: 'AIRCRAFT',
    source: '07 §1',
    evidence: /Weight band\s*→\s*`AIRCRAFT`, not `ZONE`/,
  },
];

// Rules whose citation is still open. Test cases for them would get
// ABSENT IN DOCS from the verifier, so they are reported as blocked instead of
// as gaps to fill.
const BLOCKED = [
  {
    match: /zone inactive/i,
    reason: '`rule_reference` not confirmed: 05 row 5 (Open), 07 §4',
    evidence: /Zone `active` flag\s*→\s*still unattributed/,
  },
];

// ---------------------------------------------------------------- arguments
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? resolve(args[i + 1]) : fallback;
};
const docsDir = argValue('--docs', resolve(repoRoot, '..', 'skypermit', 'docs'));
const casesDir = argValue('--cases', resolve(repoRoot, 'test-cases'));
const asJson = args.includes('--json');
const strict = args.includes('--strict');

const fail = (msg) => {
  console.error(`uncovered-rules: ${msg}`);
  process.exit(2);
};
const read = (p) => {
  if (!existsSync(p)) fail(`file not found: ${p}`);
  return readFileSync(p, 'utf8').replace(/\r\n/g, '\n').replace(/ /g, ' ');
};
const norm = (s) => s.replace(/\s+/g, ' ').trim();

// ------------------------------------------------------- 1. rules from 06 §6
const rulesDoc = read(join(docsDir, '06-business-rules.md'));
const clarifications = read(join(docsDir, '07-clarifications.md'));

const sectionStart = rulesDoc.search(/^## 6\..*rule_reference/m);
if (sectionStart < 0) fail('06-business-rules.md: section "## 6. `rule_reference` values" not found');
const sectionRest = rulesDoc.slice(sectionStart);
const sectionEnd = sectionRest.slice(3).search(/^(## |---)/m);
const section = sectionEnd >= 0 ? sectionRest.slice(0, sectionEnd + 3) : sectionRest;

const rules = [];
const skipped = [];
for (const line of section.split('\n')) {
  if (!line.startsWith('|') || /^\|\s*-/.test(line)) continue;
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  if (cells.length < 3 || /^gate$/i.test(cells[0])) continue;
  const gate = (cells[0].match(/`([A-Z_]+)`/) || [])[1];
  const ref = (cells[2].match(/`([^`]+)`/) || [])[1];
  const condition = cells[1];
  if (!ref) continue;
  if (!GATES.includes(gate)) {
    skipped.push({ condition, rule_reference: norm(ref), why: 'not a gate rule (06 §6 marks it n/a)' });
    continue;
  }
  rules.push({ gate, condition, rule_reference: norm(ref), corrections: [] });
}
if (rules.length === 0) fail('06-business-rules.md §6: no gate rows parsed; has the table format changed?');

// ------------------------------------------------- 2. apply 07 (07 governs)
const warnings = [];
for (const o of OVERRIDES_FROM_07) {
  if (!o.evidence.test(clarifications)) {
    warnings.push(`07-clarifications.md no longer contains the text behind override "${o.source}"; check it by hand.`);
    continue;
  }
  for (const r of rules.filter((r) => o.match.test(r.condition))) {
    if (r.gate !== o.gate) {
      r.corrections.push(`gate ${r.gate} → ${o.gate} per ${o.source}`);
      r.gate = o.gate;
    } else {
      r.corrections.push(`gate confirmed by ${o.source}`);
    }
  }
}
for (const b of BLOCKED) {
  if (!b.evidence.test(clarifications)) {
    warnings.push(`07-clarifications.md no longer marks "${b.match.source}" as unresolved; check 05 and remove it from BLOCKED if resolved.`);
    continue;
  }
  for (const r of rules.filter((r) => b.match.test(r.condition))) r.blocked = b.reason;
}

// ------------------------------------------------------ 3. read test cases
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : name.endsWith('.md') ? [p] : [];
  });

// Text of a "**Field:**" block: from the label to the next "**Field:**" label.
const field = (text, label) => {
  const m = text.match(new RegExp(`^\\*\\*${label}:\\*\\*([\\s\\S]*?)(?=^\\*\\*[^*\\n]+:\\*\\*|(?![\\s\\S]))`, 'm'));
  return m ? norm(m[1]) : '';
};

const cases = existsSync(casesDir)
  ? walk(casesDir).filter((path) => !/^API-/.test(basename(path))).map((path) => {
      const text = read(path);
      const id = ((text.match(/^#{1,3} (E2E-[A-Z]+-\d+)/m) || [])[1]) || null;
      return {
        id,
        path: relative(repoRoot, path).replace(/\\/g, '/'),
        docRef: field(text, 'Doc ref'),
        expected: field(text, 'Expected result'),
      };
    })
  : [];

// --------------------------------------------------------- 4. compare lists
// The gate(s) a case's Expected result says FAIL. Recognised forms:
//   `flight-request-gate-result-ZONE` has `data-gate-status="FAIL"`
//   failing gate is `ZONE`   /   failing gate `ZONE`   /   failing_gate: ZONE
//   The `ZONE` gate is the failing gate   /   `ZONE` gate fails
const G = GATES.join('|');
const FAILING_GATE_PATTERNS = [
  new RegExp(`gate-result-(${G})\`?\\s+(?:has|shows)\\s+\`?data-gate-status="FAIL"`, 'g'),
  new RegExp(`failing[ _]gate\\s*(?:is\\s*|:\\s*)?\`?(${G})\\b`, 'gi'),
  new RegExp(`\`(${G})\`\\s+gate\\s+(?:is the failing gate|fails)`, 'g'),
];
// Keep in sync with the same function in lint-test-cases.mjs.
const failingGates =(expected) => {
  const found = new Set();
  for (const re of FAILING_GATE_PATTERNS) for (const m of expected.matchAll(re)) found.add(m[1].toUpperCase());
  return found;
};
for (const r of rules) {
  r.covered_by = cases
    .filter((c) => c.docRef.includes(r.rule_reference) && failingGates(c.expected).has(r.gate))
    .map((c) => c.id || c.path);
}

// Next free ID per prefix (numbering is per prefix across all of test-cases/).
const nextIds = { OP: 1, REV: 1, X: 1 };
for (const c of cases) {
  const m = (c.id || '').match(ID_RE);
  if (m) nextIds[m[1]] = Math.max(nextIds[m[1]], Number(m[2]) + 1);
}
const fmtId = (prefix, n) => `E2E-${prefix}-${String(n).padStart(3, '0')}`;

const uncovered = rules.filter((r) => r.covered_by.length === 0 && !r.blocked);
const blocked = rules.filter((r) => r.covered_by.length === 0 && r.blocked);
const byGate = Object.fromEntries(
  GATES.map((g) => [
    g,
    {
      total: rules.filter((r) => r.gate === g).length,
      uncovered: uncovered.filter((r) => r.gate === g),
      blocked: blocked.filter((r) => r.gate === g),
      covered: rules.filter((r) => r.gate === g && r.covered_by.length > 0),
    },
  ]),
);

// ------------------------------------------------------------------ output
if (asJson) {
  const strip = ({ gate, condition, rule_reference, corrections, blocked, covered_by }) => ({
    gate, condition, rule_reference, corrections, ...(blocked ? { blocked } : {}), covered_by,
  });
  console.log(
    JSON.stringify(
      {
        sources: {
          rules: relative(repoRoot, join(docsDir, '06-business-rules.md')).replace(/\\/g, '/') + ' §6',
          corrections: relative(repoRoot, join(docsDir, '07-clarifications.md')).replace(/\\/g, '/'),
          cases: relative(repoRoot, casesDir).replace(/\\/g, '/'),
        },
        totals: { rules: rules.length, uncovered: uncovered.length, blocked: blocked.length, cases: cases.length },
        by_gate: Object.fromEntries(
          GATES.map((g) => [g, {
            uncovered: byGate[g].uncovered.map(strip),
            blocked: byGate[g].blocked.map(strip),
            covered: byGate[g].covered.map(strip),
          }]),
        ),
        next_ids: Object.fromEntries(Object.entries(nextIds).map(([p, n]) => [p, fmtId(p, n)])),
        not_gate_rules: skipped,
        warnings,
      },
      null,
      2,
    ),
  );
} else {
  const out = [];
  out.push('# Uncovered gate rules');
  out.push('');
  out.push(`Rules: \`06-business-rules.md\` §6, corrected by \`07-clarifications.md\`. Cases scanned: ${cases.length}.`);
  out.push(`Rules: ${rules.length} · uncovered: ${uncovered.length} · blocked: ${blocked.length} · covered: ${rules.length - uncovered.length - blocked.length}`);
  for (const g of GATES) {
    const s = byGate[g];
    out.push('');
    out.push(`## ${g} (${s.uncovered.length} uncovered of ${s.total})`);
    if (s.total === 0) out.push('- no rules in 06 §6');
    for (const r of s.uncovered) {
      out.push(`- [ ] \`${r.rule_reference}\`: ${r.condition}${r.corrections.length ? ` _(${r.corrections.join('; ')})_` : ''}`);
    }
    for (const r of s.blocked) out.push(`- [blocked] \`${r.rule_reference}\`: ${r.condition}. ${r.blocked}`);
    for (const r of s.covered) out.push(`- [x] \`${r.rule_reference}\`: ${r.condition} (${r.covered_by.join(', ')})`);
  }
  out.push('');
  out.push(`Next free IDs: ${Object.entries(nextIds).map(([p, n]) => fmtId(p, n)).join(', ')}`);
  if (skipped.length) {
    out.push('');
    out.push('Not counted (not gate rules):');
    for (const s of skipped) out.push(`- \`${s.rule_reference}\`: ${s.condition}`);
  }
  if (warnings.length) {
    out.push('');
    out.push('Warnings:');
    for (const w of warnings) out.push(`- ${w}`);
  }
  console.log(out.join('\n'));
}

process.exit(strict && uncovered.length > 0 ? 1 : 0);

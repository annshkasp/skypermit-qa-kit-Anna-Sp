#!/usr/bin/env node
// run-postman-collection.mjs
//
// Runs a Postman collection once through the Postman CLI and reports one result
// per test case, in the input format of the testomat-sync skill (`report`).
// Used by the postman-cli-run skill. No dependencies (Node >= 18).
//
//   node scripts/run-postman-collection.mjs check <collection> <environment> [options]
//   node scripts/run-postman-collection.mjs run   <collection> <environment> --confirm <code> [options]
//
// <collection>, <environment>: Postman IDs, or local JSON files.
// Options:
//   --run-id <id>                      Testomat.io run
//   --tests API-001=<test_id>,...      test_id of every case in that run
//
// `check` sends nothing to the app and prints a confirm code. `run` needs that
// code, so a collection or environment changed since the check is not run.
//
// The raw CLI report holds passwords, cookies and response bodies. It goes to a
// temporary folder that is always deleted; only redacted files are written to
// api-automation/runs/. It never changes the collection and never retries.
//
// Secrets: `operatorPassword` is generated for each run. Any other secret comes
// from the OS variable POSTMAN_VAR_<name>, or from the environment itself.
//
// Exit code: 0 = ready / all cases passed, 1 = problems found / some case did not
// pass, 2 = could not run or the results cannot be trusted.

import { createHash, randomBytes } from 'node:crypto';
import { spawnSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const runsDir = join(repoRoot, 'api-automation', 'runs');
const CASE = /^(API-(?:[A-Z0-9]+-)*\d+): \S/;
const SETUP = /^Setup: \S/;
const GENERATED = 'operatorPassword';
const SECRET_NAME = /passw|secret|token|cookie|api[-_]?key|credential/i;
const MASK = /^[*•]+$/;

let tempDir = null;
const cleanUp = () => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  tempDir = null;
};
process.on('exit', cleanUp);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(2));
const die = (message) => {
  console.error(`run-postman-collection: ${message}`);
  process.exit(2);
};

// ---------- arguments

const [mode, collectionRef, environmentRef, ...rest] = process.argv.slice(2);
if (!['check', 'run'].includes(mode) || !collectionRef || !environmentRef) {
  die('usage: check|run <collection> <environment> [--confirm <code>] [--run-id <id>] [--tests API-001=<test_id>,...]');
}
const opts = {};
for (let i = 0; i < rest.length; i += 2) {
  if (!['--confirm', '--run-id', '--tests'].includes(rest[i]) || rest[i + 1] === undefined) die(`bad option: ${rest[i]}`);
  opts[rest[i].slice(2)] = rest[i + 1];
}
for (const ref of [collectionRef, environmentRef]) {
  if (!existsSync(ref) && !/^[\w-]+$/.test(ref)) die(`not a Postman ID or an existing file: ${ref}`);
}
const testIds = new Map();
for (const pair of (opts.tests || '').split(',').filter(Boolean)) {
  const [caseId, testId] = pair.split('=').map((s) => s.trim());
  if (!caseId || !testId || testIds.has(caseId)) die(`bad --tests entry: ${pair}`);
  testIds.set(caseId, testId);
}
if (Boolean(opts['run-id']) !== testIds.size > 0) die('--run-id and --tests go together');

// ---------- Postman CLI

// A shell is needed for postman.cmd on Windows. Arguments are only IDs and paths.
const local = join(repoRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'postman.cmd' : 'postman');
const cli = existsSync(local) ? `"${local}"` : 'postman';
const command = (args) => [cli, ...args.map((a) => (/^[\w-]+$/.test(a) ? a : `"${a}"`))].join(' ');

const load = (kind, ref) => {
  if (existsSync(ref)) return JSON.parse(readFileSync(ref, 'utf8'));
  const r = spawnSync(command([kind, 'get', ref, '--json']), { shell: true, encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 28 });
  try {
    return JSON.parse(r.stdout);
  } catch {
    // The output is not shown: it may hold environment values.
    return die(`cannot read ${kind} ${ref} (exit ${r.status}). Check the ID and \`postman whoami\`.`);
  }
};

// ---------- collection and environment

const collection = load('collection', collectionRef);
const environment = load('environment', environmentRef);
const collectionName = collection.name || collection.info?.name;

// Accepts both the CLI's V3 JSON and a local v2.1 file.
const requests = [];
const scripts = [];
const walk = (node, folder) => {
  for (const s of node.scripts || []) scripts.push(s.code || '');
  for (const e of node.event || []) scripts.push([e.script?.exec || []].flat().join('\n'));
  for (const item of node.items || node.item || []) {
    if (item.items || item.item) walk(item, item.name);
    else {
      const req = item.request || item;
      const own = scripts.length;
      walk({ scripts: item.scripts, event: item.event });
      const url = typeof req.url === 'string' ? req.url : req.url?.raw || '';
      requests.push({
        id: String(item.id || '').replace(/^\d+-(?=.{36}$)/, ''),
        name: item.name, folder, method: req.method, url,
        text: JSON.stringify([url, req.headers || req.header, req.body, req.auth]),
        hasTests: scripts.slice(own).some((s) => /pm\.test\s*\(/.test(s)),
      });
    }
  }
};
walk(collection, null);

const values = (environment.values || []).filter((v) => v.key);
const isSecret = (v) => v.type === 'secret' || v.secret === true || SECRET_NAME.test(v.key);
const resolved = values.map((v) => {
  let value = MASK.test(v.value || '') ? '' : v.value || '';
  let enabled = v.enabled !== false;
  if (isSecret(v)) {
    const fromOs = process.env[`POSTMAN_VAR_${v.key}`];
    if (v.key === GENERATED) value = `Qa1-${randomBytes(15).toString('hex')}`;
    else if (fromOs) value = fromOs;
    if (v.key === GENERATED || fromOs) enabled = true;
  }
  return { key: v.key, value, type: isSecret(v) ? 'secret' : 'default', enabled };
});

const caseOf = (name) => (String(name).match(CASE) || [])[1] || null;
const cases = [...new Set(requests.map((r) => caseOf(r.name)).filter(Boolean))].sort();

const findProblems = () => {
  const problems = [];
  if (!cases.length) problems.push('no request is named "<case id>: …" with an API-… case ID');
  const names = new Map();
  for (const r of requests) {
    if (!caseOf(r.name) && !SETUP.test(r.name)) problems.push(`request can't be matched to a case: "${r.name}"`);
    if (caseOf(r.name) && !r.hasTests) problems.push(`request has no assertions: "${r.name}"`);
    names.set(r.name, (names.get(r.name) || 0) + 1);
  }
  for (const [n, count] of names) if (count > 1) problems.push(`request name is used ${count} times: "${n}"`);

  const allScripts = scripts.join('\n');
  const inEnv = new Map(resolved.filter((v) => v.enabled).map((v) => [v.key, v.value]));
  const inCollection = new Set((collection.variables || collection.variable || []).map((v) => v.key));
  const setByScript = new Set([...allScripts.matchAll(/\.set\(\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]));
  const used = new Set([
    ...[...requests.map((r) => r.text).join('\n').matchAll(/\{\{([^{}$][^{}]*)\}\}/g)].map((m) => m[1].trim()),
    ...[...allScripts.matchAll(/pm\.environment\.get\(\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]),
  ]);
  for (const name of [...used].sort()) {
    if (setByScript.has(name) || inCollection.has(name) || inEnv.get(name)) continue;
    const secret = resolved.some((v) => v.key === name && v.type === 'secret') || SECRET_NAME.test(name);
    problems.push(`variable has no value: ${name}${secret ? ` (secret: set the OS variable POSTMAN_VAR_${name})` : ''}`);
  }
  for (const v of resolved) {
    if (v.type === 'secret' && v.enabled && v.value && v.value.length < 6) problems.push(`secret is too short to redact reliably: ${v.key}`);
  }
  if (testIds.size) {
    for (const c of cases) if (!testIds.has(c)) problems.push(`case is in the collection but not in the Testomat.io run: ${c}`);
    for (const c of testIds.keys()) if (!cases.includes(c)) problems.push(`case is in the Testomat.io run but not in the collection: ${c}`);
  }
  return problems;
};
const problems = findProblems();

const baseUrl = resolved.find((v) => v.key === 'baseUrl')?.value || null;
const confirm = createHash('sha256')
  .update(JSON.stringify([
    collectionRef, environmentRef, requests, scripts,
    values.map((v) => [v.key, v.enabled, isSecret(v) ? null : v.value]),
    opts['run-id'] || null, [...testIds],
  ]))
  .digest('hex').slice(0, 12);

if (mode === 'check') {
  const creates = {};
  for (const r of requests) {
    const path = r.url.replace(/^.*?\}\}/, '').replace(/^\/api\/v1/, '');
    if (r.method === 'POST' && /^\/(operators|pilots|aircraft|flight-requests)\/?$/.test(path)) creates[path] = (creates[path] || 0) + 1;
  }
  console.log(JSON.stringify({
    ready: problems.length === 0, problems,
    collection: collectionName, environment: environment.name, base_url: baseUrl,
    other_hosts: [...new Set(requests.map((r) => (r.url.match(/^(?:\{\{[^}]+\}\}|\w+:\/\/[^/]+|[^/]+)/) || [''])[0]).filter((u) => u !== '{{baseUrl}}'))],
    cases, requests: requests.length, creates,
    confirm: problems.length ? null : confirm,
  }, null, 2));
  process.exit(problems.length ? 1 : 0);
}
if (problems.length) die(`not ready to run:\n- ${problems.join('\n- ')}`);
if (opts.confirm !== confirm) die('the confirm code does not match. Something changed since `check`, or it was not run: run `check` again and ask the user again.');

// ---------- the CLI's YAML report (only the subset of YAML that the CLI writes)

const scalar = (s) => {
  if (s === '[]') return [];
  if (s === '{}') return {};
  if (s === 'null' || s === '~') return null;
  if (s === 'true' || s === 'false') return s === 'true';
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s[0] === "'") {
    if (!/^'(?:[^']|'')*'$/.test(s)) throw new Error('unsupported YAML string');
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s[0] === '"') return JSON.parse(s.replace(/\\x([0-9a-fA-F]{2})/g, '\\u00$1').replace(/\\e/g, '\\u001b').replace(/\\0/g, '\\u0000'));
  return s;
};
const parseYaml = (text) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  const indentOf = (l) => l.length - l.trimStart().length;
  const skipBlank = () => { while (i < lines.length && !lines[i].trim()) i++; };
  const inline = (s, parent) => {
    const block = s.match(/^([|>])(\d?)([+-]?)$/);
    if (!block) return scalar(s);
    const out = [];
    while (i < lines.length && (!lines[i].trim() || indentOf(lines[i]) > parent)) out.push(lines[i++]);
    while (out.length && !out.at(-1).trim()) out.pop();
    const first = out.find((l) => l.trim());
    const pad = block[2] ? parent + Number(block[2]) : first ? indentOf(first) : 0;
    return out.map((l) => l.slice(pad)).join(block[1] === '|' ? '\n' : ' ');
  };
  const node = (indent) => {
    const isList = /^-( |$)/.test(lines[i].slice(indent));
    const out = isList ? [] : {};
    for (skipBlank(); i < lines.length && indentOf(lines[i]) === indent; skipBlank()) {
      const line = lines[i].slice(indent);
      if (isList) {
        if (!/^-( |$)/.test(line)) break;
        const value = line.slice(2);
        if (/^(?:[\w$.-]+|'(?:[^']|'')*'|"(?:[^"\\]|\\.)*"):(?: |$)/.test(value)) {
          lines[i] = ' '.repeat(indent + 2) + value;
          out.push(node(indent + 2));
        } else {
          i++;
          out.push(inline(value, indent));
        }
        continue;
      }
      const m = line.match(/^([\w$.-]+|'(?:[^']|'')*'|"(?:[^"\\]|\\.)*"):(?: (.*))?$/);
      if (!m) throw new Error('unsupported YAML line');
      i++;
      if (m[2]) { out[scalar(m[1])] = inline(m[2], indent); continue; }
      skipBlank();
      const next = i < lines.length ? indentOf(lines[i]) : -1;
      const nested = next > indent || (next === indent && /^-( |$)/.test(lines[i].slice(indent)));
      out[scalar(m[1])] = nested ? node(next) : null;
    }
    return out;
  };
  skipBlank();
  if (i >= lines.length) return null;
  const result = node(indentOf(lines[i]));
  skipBlank();
  if (i < lines.length) throw new Error('unsupported YAML structure');
  return result;
};

// ---------- run once

tempDir = mkdtempSync(join(tmpdir(), 'postman-run-'));
const rawDir = join(tempDir, 'raw');
const envFile = join(tempDir, 'environment.json');
writeFileSync(envFile, JSON.stringify({ name: environment.name, values: resolved }), { mode: 0o600 });

const started = new Date();
const consoleText = await new Promise((done) => {
  const child = spawn(
    command(['collection', 'run', collectionRef, '-e', envFile, '--output', rawDir, '--timeout-request', '30000', '--timeout', '540000',
      ...(existsSync(collectionRef) ? ['--no-report-events'] : [])]),
    { shell: true, cwd: repoRoot },
  );
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  child.on('close', () => done(out));
  child.on('error', () => done(out));
});

const files = existsSync(rawDir) ? readdirSync(rawDir) : [];
const rawOf = (suffix) => {
  const f = files.find((name) => name.endsWith(suffix));
  return f ? readFileSync(join(rawDir, f), 'utf8') : null;
};
const rawExecutions = rawOf('run-executions.yaml');
const rawSummary = rawOf('run-summary.yaml');
// The console text is not shown: it may hold secrets, and wrapped lines can't be redacted.
if (!rawExecutions || !rawSummary) die('the Postman CLI produced no report, so there are no results. Check `postman whoami` and the network. Requests may already have been sent.');

let executions;
let summary;
try {
  summary = parseYaml(rawSummary);
  executions = rawExecutions.replace(/\r\n/g, '\n').split(/^---$/m).map(parseYaml).filter((d) => d?.item);
} catch (e) {
  die(`cannot read the CLI report (${e.message}), so there are no results. The run itself took place.`);
}
const allTests = executions.flatMap((e) => e.tests || []);
const count = (status) => allTests.filter((t) => t.status === status).length;
if (
  summary.stats?.executedRequests?.executed !== executions.length ||
  summary.stats?.tests?.executed !== allTests.length ||
  summary.stats?.tests?.failed !== count('failed')
) die('the CLI summary and its request list disagree, so the results cannot be trusted. The run itself took place.');

// ---------- redaction

const secrets = new Set(resolved.filter((v) => v.type === 'secret' && v.value).map((v) => v.value));
for (const e of executions) {
  for (const h of [...(e.request?.headers || []), ...(e.response?.headers || [])]) {
    const value = String(h.value ?? '');
    if (/^set-cookie$/i.test(h.key)) secrets.add(value.split(';')[0].split('=').slice(1).join('='));
    else if (/^cookie$/i.test(h.key)) for (const c of value.split(/;\s*/)) secrets.add(c.split('=').slice(1).join('='));
    else if (/^(proxy-)?authorization$/i.test(h.key)) value.split(' ').forEach((p) => secrets.add(p));
    else if (SECRET_NAME.test(h.key) && !/^postman-token$/i.test(h.key)) secrets.add(value);
  }
}
const needles = [...new Set([...secrets].filter((s) => s.length >= 6).flatMap((s) => [
  s, encodeURIComponent(s), JSON.stringify(s).slice(1, -1), Buffer.from(s).toString('base64').replace(/=+$/, ''),
]))].sort((a, b) => b.length - a.length);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Assertion messages can cut a long value short, so its first characters count too.
const patterns = [
  ...needles.map((s) => new RegExp(escape(s), 'g')),
  ...needles.filter((s) => s.length >= 12).map((s) => new RegExp(`${escape(s.slice(0, 8))}[^\\s'",;}\\]]*`, 'g')),
  /\b(?:base64-)?eyJ[\w-]{5,}[\w.+/=-]*/g,
  /\bBearer\s+[\w.~+/=-]{6,}/gi,
];
const FIELD = /((?:[\w-]*(?:passw|secret|token|cookie|api[-_]?key|credential)[\w-]*)["'\\]*\s*[:=]\s*)(\\?["'])(?!\*\*\*)(?:(?!\2).)*\2/gi;
const redact = (s) => patterns.reduce((t, re) => t.replace(re, '***'), String(s)).replace(FIELD, '$1$2***$2');
const leaks = (s) => patterns.some((re) => { re.lastIndex = 0; return re.test(s); });

// ---------- one result per case

const short = (s) => { const t = redact(s).replace(/\s+/g, ' ').trim(); return t.length > 500 ? `${t.slice(0, 500)}…` : t; };
const byRequest = (r) => executions.filter((e) => (r.id ? e.item.id === r.id : e.item.name === r.name));
const failuresOf = (e) => {
  const code = e.response ? `HTTP ${e.response.code}` : 'no response';
  const errors = (e.errors || []).map((x) => `${e.item.name} (${code}): ${x.source === 'request' ? 'request error' : 'script error'}: ${x.name}: ${x.message}`);
  // With no response every assertion fails for the same reason: report the cause only.
  const tests = e.response || !errors.length ? (e.tests || []).filter((t) => t.status === 'failed') : [];
  return [...errors, ...tests.map((t) => `${e.item.name} (${code}): "${t.name}": ${t.error?.message ?? 'failed'}`)];
};
const setupFailures = requests.filter((r) => SETUP.test(r.name)).flatMap((r) => byRequest(r).flatMap(failuresOf));

const results = cases.map((caseId) => {
  const own = requests.filter((r) => caseOf(r.name) === caseId).map((r) => ({ r, runs: byRequest(r) }));
  const failed = own.flatMap(({ runs }) => runs.flatMap(failuresOf));
  const notRun = own.filter(({ runs }) => !runs.length).map(({ r }) => r.name);
  const unchecked = own.filter(({ runs }) => runs.some((e) => !e.tests?.length || e.tests.some((t) => t.status !== 'passed'))).map(({ r }) => r.name);
  const base = { case_id: caseId, test_id: testIds.get(caseId) ?? null };
  if (failed.length) return { ...base, status: 'failed', message: failed.map(short).join('\n') };
  if (notRun.length) {
    const why = setupFailures.length ? ` Setup failed: ${short(setupFailures[0])}` : ' The run stopped before it.';
    return { ...base, status: 'skipped', message: `Not executed: ${short(notRun.join(', '))}.${why}` };
  }
  if (unchecked.length) return { ...base, status: 'skipped', message: `Not every assertion was executed: ${short(unchecked.join(', '))}` };
  return { ...base, status: 'passed' };
});
const total = (status) => results.filter((r) => r.status === status).length;

// ---------- redacted log

const pad = (n) => String(n).padStart(2, '0');
const stamp = `${started.getFullYear()}${pad(started.getMonth() + 1)}${pad(started.getDate())}-${pad(started.getHours())}${pad(started.getMinutes())}${pad(started.getSeconds())}`;
const slug = String(collectionName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'collection';
const outDir = join(runsDir, `${stamp}-${slug}`);
const log = [
  `Collection:  ${collectionName} (${collectionRef})`,
  `Environment: ${environment.name} (${environmentRef})`,
  `Base URL:    ${baseUrl}`,
  `Started:     ${started.toISOString()}`,
  `Cases:       ${total('passed')} passed, ${total('failed')} failed, ${total('skipped')} skipped`,
  '',
];
for (const e of executions) {
  const { path = [], query = [] } = e.request?.url || {};
  const q = (query || []).map((x) => `${x.key}=${x.value}`).join('&');
  log.push(`${e.item.name}`, `  ${e.request?.method} /${[path].flat().join('/')}${q ? `?${q}` : ''} -> ${e.response ? `${e.response.code} ${e.response.status}, ${e.response.responseTime} ms` : 'no response'}`);
  for (const t of e.tests || []) log.push(`  ${t.status.toUpperCase().padEnd(7)} ${t.name}${t.error ? `\n          ${t.error.message}` : ''}`);
  for (const x of e.errors || []) log.push(`  ERROR   ${x.source}: ${x.name}: ${x.message}`);
  log.push('');
}
for (const r of requests.filter((x) => !byRequest(x).length)) log.push(`${r.name}\n  NOT EXECUTED\n`);

const report = {
  collection: collectionName, environment: environment.name, base_url: baseUrl, started: started.toISOString(),
  passed: total('passed'), failed: total('failed'), skipped: total('skipped'),
  requests_executed: executions.length, assertions: allTests.length, assertions_failed: count('failed'),
  setup_failures: setupFailures.map(short),
  cloud_url: (consoleText.match(/https:\/\/go\.postman\.co\/\S*\/run\/[\w-]+/) || [null])[0],
  log: relative(repoRoot, outDir).replace(/\\/g, '/'),
  report: { run_id: opts['run-id'] ?? null, results },
};
const logText = redact(log.join('\n'));
const reportText = JSON.stringify(report, null, 2);
if (leaks(logText) || leaks(reportText)) die('a secret was still present after redaction, so no log or result was written. The run itself took place.');

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'run.log'), logText, 'utf8');
writeFileSync(join(outDir, 'report.json'), `${reportText}\n`, 'utf8');
console.log(reportText);
process.exitCode = results.every((r) => r.status === 'passed') ? 0 : 1;

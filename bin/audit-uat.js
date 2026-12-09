#!/usr/bin/env node
// bin/audit-uat.js
// TASK-223 — CLI: list `status: "done"` tickets missing a valid UAT verdict
// (per task-store.js's hasRecordedUatVerdict — the SAME check the close
// guard enforces, not a copy), split into a frozen historical baseline
// (closed on/before docs/uat-baseline.md's cutoff date) and post-cutoff
// debt (closed after it). See docs/uat-baseline.md for the cutoff's
// justification and the measured baseline this ticket's own first run
// produced.
//
// Usage:
//   node bin/audit-uat.js             # human-readable report on stdout
//   node bin/audit-uat.js --json      # {ok, ...report} on stdout
//
// Exit codes (TASK-223 AC6 — empty-result contract: an ambiguous
// empty/zero result must be distinguishable from "the thing that finds
// work is broken and found nothing"):
//   0 — board read OK (TASK-249: the audit is a DEBT view, never a gate). Three
//       distinct printed sub-cases, never a bare "OK":
//         (a) examined_done_count > 0, no debt — a QUALIFIED zero: "N done
//             tickets examined, N_baseline frozen, 0 post-cutoff without a uat verdict".
//         (b) examined_done_count === 0 — "no done tickets on the board to examine".
//         (c) actionable.count > 0 — post-cutoff closes without a uat verdict
//             (any tier). Prints `UAT_AUDIT_DEBT: count=N` plus the ticket keys;
//             the RESULT says "debt", not "violations", and points to
//             `npm run gate:uat`, the control that blocks (exit 2 there).
//             If any of those tickets is needsUat (src/uat-gate.js — the predicate
//             gate:uat uses), a distinct `UAT_AUDIT_GATE_VIOLATIONS: count=N <keys>`
//             line names them and the RESULT says they ARE gate violations (the
//             audit still exits 0; only gate:uat blocks). "NOT a violation" is
//             said only about debt that is not needsUat.
//   1 — board read/parse failure (tasks/ missing or unreadable, or a task
//       file failed to parse). `{ok:false, code:'E_BOARD_READ_FAILURE',
//       message}` on stdout, message on stderr — mirrors bin/pack-ctl.js's
//       {ok:false, code, message} convention.
//   (no exit 2 here: only `npm run gate:uat` exits 2, on a real needs-UAT violation.
//   The regression signal is the needsUat-scoped sensors and gate:uat, not this count.)

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { resolveRepoRoot } from '../src/repo-root.js';
import { TASK_FILENAME_RE } from '../src/task-store.js';
import { computeUatAuditReport } from '../src/uat-audit.js';
import { computeUatGateReport } from '../src/uat-gate.js';

/**
 * Read every tasks/TASK-<digits>.json file under `repoRoot` and parse it.
 * READ-ONLY (AC5): uses only readdirSync/readFileSync, never opens tasks/ in
 * a write mode — no mkdirSync, no writeFileSync, no rename, ever. Throws
 * with a descriptive message on any read/parse failure so the caller can
 * distinguish "board unreadable" from "board read fine, zero results"
 * (AC6).
 */
export function readBoardTasks(repoRoot) {
  const dir = join(repoRoot, 'tasks');
  let entries;
  try {
    entries = readdirSync(dir);
  } catch (err) {
    throw new Error(`audit-uat: could not read ${dir}: ${err.message}`);
  }

  const files = entries.filter((name) => TASK_FILENAME_RE.test(name));
  const tasks = [];
  for (const name of files) {
    const filePath = join(dir, name);
    let raw;
    try {
      raw = readFileSync(filePath, 'utf8');
    } catch (err) {
      throw new Error(`audit-uat: could not read ${filePath}: ${err.message}`);
    }
    // A zero-byte file is createTask's exclusive-create reservation window,
    // not corruption — same policy as task-store.js's readAllTasks. Skipped
    // silently; non-empty invalid JSON still throws below.
    if (raw.length === 0) continue;
    try {
      tasks.push(JSON.parse(raw));
    } catch (err) {
      throw new Error(`audit-uat: ${filePath} is not valid JSON: ${err.message}`);
    }
  }
  return tasks;
}

/** Marker line printed when post-cutoff debt exists (TASK-249). */
export const DEBT_MARKER = 'UAT_AUDIT_DEBT';

/** Marker line naming debt tickets that gate:uat WILL fail on (needsUat). */
export const GATE_VIOLATIONS_MARKER = 'UAT_AUDIT_GATE_VIOLATIONS';

/**
 * Keys of the debt tickets that are gate violations: taken straight from
 * computeUatGateReport (what bin/ci-uat-gate.js uses), so this set equals the
 * gate's by construction — no key join, immune to duplicate keys.
 */
export function gateViolationKeys(_report, tasks) {
  return computeUatGateReport({ tasks: tasks || [] }).actionable.tickets.map((t) => t.key);
}

/** Human-readable rendering of a computeUatAuditReport result. */
export function formatReport(report, gateViolations = []) {
  const lines = [];
  lines.push(`cutoff_date: ${report.cutoff_date}`);
  lines.push(`tickets_on_board: ${report.total_tickets_on_board}`);
  lines.push(`done_tickets_examined: ${report.examined_done_count}`);

  if (report.examined_done_count === 0) {
    lines.push(
      'RESULT: no done tickets on the board to examine — an empty examined set, '
        + 'not a read failure and not a claim that 0 tickets are compliant.',
    );
    return lines.join('\n');
  }

  lines.push(`missing_uat_total: ${report.missing_uat_total}`);
  lines.push(
    `baseline (frozen, closed on/before ${report.cutoff_date}): ${report.baseline.count}`
      + ` — by tier: ${JSON.stringify(report.baseline.by_tier)}`,
  );
  lines.push(`actionable (closed after ${report.cutoff_date}): ${report.actionable.count}`);

  if (report.actionable.count > 0) {
    lines.push(`  ${report.actionable.tickets.map((t) => t.key).join(', ')}`);
    // Stable machine-greppable marker (TASK-249 CU1) — debt, not a failure.
    lines.push(`${DEBT_MARKER}: count=${report.actionable.count}`);
    const n = gateViolations.length;
    if (n > 0) {
      lines.push(`${GATE_VIOLATIONS_MARKER}: count=${n} ${gateViolations.join(' ')}`);
      lines.push(
        `RESULT: debt — post-cutoff closes without a uat verdict. ${n} of these needed UAT and ARE gate violations `
          + '(`npm run gate:uat` exits 2 on them); this audit stays exit 0. '
          + (n < report.actionable.count ? 'The rest are NOT violations. ' : '')
          + 'See docs/uat-baseline.md.',
      );
    } else {
      lines.push(
        'RESULT: debt — post-cutoff closes without a uat verdict (any tier, needed UAT or not). '
          + 'This is NOT a violation; the control that blocks is `npm run gate:uat` (see docs/uat-baseline.md).',
      );
    }
  } else {
    lines.push(
      `RESULT: 0 debt — QUALIFIED: board read OK, `
        + `${report.examined_done_count} done ticket(s) examined, `
        + `${report.baseline.count} frozen baseline, 0 post-cutoff without a uat verdict.`,
    );
  }
  return lines.join('\n');
}

/** Exit code for a successfully-computed report: always 0 (debt is reported, not failed — TASK-249). */
export function exitCodeFor(_report) {
  return 0;
}

export function main(argv = process.argv.slice(2)) {
  const asJson = argv.includes('--json');
  const repoRoot = resolveRepoRoot(process.env, process.cwd());

  let tasks;
  try {
    tasks = readBoardTasks(repoRoot);
  } catch (err) {
    const payload = { ok: false, code: 'E_BOARD_READ_FAILURE', message: err.message };
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(payload));
    // eslint-disable-next-line no-console
    console.error(err.message);
    process.exitCode = 1;
    return;
  }

  const report = computeUatAuditReport({ tasks });

  if (asJson) {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ ok: true, ...report, gate_violations: gateViolationKeys(report, tasks) }));
  } else {
    // eslint-disable-next-line no-console
    console.log(formatReport(report, gateViolationKeys(report, tasks)));
  }

  process.exitCode = exitCodeFor(report);
}

// Only run when invoked as the entry script (not on import from tests) —
// same convention as bin/task-board.js and bin/pack-ctl.js.
const __isEntry = import.meta.url
  ? Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href
  : (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module);

if (__isEntry) main();

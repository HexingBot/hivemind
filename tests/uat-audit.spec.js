// tests/uat-audit.spec.js
// TASK-223 — regression locks for the board-audit sensor: which `status:
// "done"` tickets lack a valid UAT verdict, split into a frozen historical
// baseline (closed on/before the cutoff) and post-cutoff debt
// (closed after it; reported with exit 0 since TASK-249).
//
// TIER: fast (tests/*.spec.js). computeUatAuditReport is pure (no disk I/O);
// the live-repo assertion at the bottom reads the repo's own already-on-disk
// tasks/*.json synchronously — same precedent as tests/graph-freshness.spec.js
// and tests/use-case-policy.spec.js. readBoardTasks's failure-path test below
// points at a nonexistent directory (a single failing readdirSync call, no
// writes, no mkdtemp) — not the makeTmpDir/process-spawn shape that belongs
// in tests/e2e/.
//
// AC coverage:
//   AC1 — "verificacion vigente" reuse: computeUatAuditReport is proved to
//         call the SAME hasRecordedUatVerdict task-store.js's checkUatGuard
//         uses (TASK-222's per-AC coverage rule included), not a re-derived
//         copy.
//   AC2 — baseline and post-cutoff debt are always reported separately, never
//         summed into one number.
//   AC6 — the three distinguishable empty-result states (qualified zero with
//         tickets examined; zero because nothing was examined; a read
//         failure) are each locked.
//   AC7 — one case WITH post-cutoff debt and one
//         WITHOUT, proving the two outputs genuinely differ.
//
// RED-GREEN EVIDENCE (do not remove — non-vacuity proof):
//   TASK-223 (debt split): forcing computeUatAuditReport's `isActionable` to
//        `false` made the AC7 differ test fail (`expected 0 to be 1`).
//   TASK-249 (exit 0 on debt): restoring exitCodeFor to the pre-TASK-249
//        `report.actionable.count > 0 ? 2 : 0` makes "exitCodeFor is 0 for debt
//        too" fail with `expected 2 to be +0`; restoring the old formatReport
//        lines makes the e2e UAT_AUDIT_DEBT / "not violations" assertions fail.
//        Fresh run captured in the TASK-249 review fix-round hand-off.
//   GREEN: with the real implementation, all specs in this file pass.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { REPO_ROOT } from './helpers/repoRoot.js';
import { TASK_FILENAME_RE, hasRecordedUatVerdict } from '../src/task-store.js';
import { computeUatAuditReport, UAT_BASELINE_CUTOFF_DATE } from '../src/uat-audit.js';
import { computeUatGateReport } from '../src/uat-gate.js';
import { whyNeededUat, describeFlagged } from './helpers/uatWhy.js';
import { readBoardTasks, formatReport, exitCodeFor, gateViolationKeys } from '../bin/audit-uat.js';

const CUTOFF = UAT_BASELINE_CUTOFF_DATE;

function doneTask(overrides) {
  return {
    key: 'TASK-000',
    status: 'done',
    verification_tier: 'tests-after',
    acceptance_criteria: ['a'],
    comments: [],
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// AC7 — a post-cutoff case and a pre-cutoff-only case produce genuinely
// different reports.
// ---------------------------------------------------------------------------

describe('AC7 — actionable vs baseline-only reports genuinely differ', () => {
  it('a ticket closed AFTER the cutoff with no uat comment is actionable, not baseline', () => {
    const tasks = [
      doneTask({ key: 'TASK-100', updated_at: '2026-01-01T00:00:00Z' }), // before cutoff
      doneTask({ key: 'TASK-101', updated_at: '2026-09-10T00:00:00Z' }), // after cutoff
    ];
    const report = computeUatAuditReport({ tasks });

    expect(report.baseline.count).toBe(1);
    expect(report.baseline.tickets.map((t) => t.key)).toEqual(['TASK-100']);
    expect(report.actionable.count).toBe(1);
    expect(report.actionable.tickets.map((t) => t.key)).toEqual(['TASK-101']);
    // AC2 — never summed into one number: missing_uat_total is reported
    // separately from (not in place of) the baseline/actionable split.
    expect(report.missing_uat_total).toBe(2);
  });

  it('the same tickets with NO post-cutoff close produce zero actionable — the two outputs differ', () => {
    const tasks = [
      doneTask({ key: 'TASK-100', updated_at: '2026-01-01T00:00:00Z' }),
      doneTask({ key: 'TASK-101', updated_at: '2026-09-09T00:00:00Z' }), // cutoff day itself — still baseline
    ];
    const report = computeUatAuditReport({ tasks });

    expect(report.baseline.count).toBe(2);
    expect(report.actionable.count).toBe(0);
  });

  it('exitCodeFor is 0 for debt too — the audit is a debt view, only gate:uat blocks (TASK-249)', () => {
    const withActionable = computeUatAuditReport({
      tasks: [doneTask({ key: 'TASK-101', updated_at: '2026-09-10T00:00:00Z' })],
    });
    const withoutActionable = computeUatAuditReport({
      tasks: [doneTask({ key: 'TASK-100', updated_at: '2026-01-01T00:00:00Z' })],
    });
    expect(exitCodeFor(withActionable)).toBe(0);
    expect(exitCodeFor(withoutActionable)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// AC1 — reuses task-store.js's hasRecordedUatVerdict verbatim (the SAME
// check checkUatGuard enforces, coverage rule included), not a copy.
// ---------------------------------------------------------------------------

describe('AC1 — computeUatAuditReport uses the CURRENT hasRecordedUatVerdict, not a re-derived copy', () => {
  it('a done ticket whose uat comment covers every AC is NOT a finding', () => {
    const task = doneTask({
      key: 'TASK-200',
      acceptance_criteria: ['a', 'b'],
      comments: [{
        author: 'uat',
        at: '2026-01-01T00:00:00Z',
        body: '1. did a\nVerdict: PASS\n2. did b\nVerdict: PASS\nOverall result: PASS',
      }],
    });
    expect(hasRecordedUatVerdict(task)).toBe(true); // sanity: proves the fixture itself is valid
    const report = computeUatAuditReport({ tasks: [task] });
    expect(report.missing_uat_total).toBe(0);
  });

  it('a done ticket whose uat comment covers only SOME ACs is a finding (TASK-222 coverage rule)', () => {
    const task = doneTask({
      key: 'TASK-201',
      acceptance_criteria: ['a', 'b'],
      comments: [{
        author: 'uat',
        at: '2026-01-01T00:00:00Z',
        body: '1. did a\nVerdict: PASS\nOverall result: PASS',
      }],
    });
    expect(hasRecordedUatVerdict(task)).toBe(false); // sanity: proves TASK-222's rule is what flags this
    const report = computeUatAuditReport({ tasks: [task] });
    expect(report.missing_uat_total).toBe(1);
    expect(report.baseline.tickets[0].key).toBe('TASK-201');
  });

  it('by_tier breaks the baseline down by verification_tier, "(none)" for a missing field', () => {
    const tasks = [
      doneTask({ key: 'TASK-300', verification_tier: 'tdd' }),
      doneTask({ key: 'TASK-301', verification_tier: undefined }),
      doneTask({ key: 'TASK-302', verification_tier: 'tests-after' }),
    ];
    const report = computeUatAuditReport({ tasks });
    expect(report.baseline.by_tier).toEqual({ tdd: 1, '(none)': 1, 'tests-after': 1 });
  });
});

// ---------------------------------------------------------------------------
// AC6 — empty-result contract: the three states are distinguishable.
// ---------------------------------------------------------------------------

describe('AC6 — empty-result contract: three distinguishable states', () => {
  it('state (a): a qualified zero — tickets were examined, none actionable', () => {
    const report = computeUatAuditReport({
      tasks: [doneTask({ key: 'TASK-400', updated_at: '2026-01-01T00:00:00Z' })],
    });
    expect(report.examined_done_count).toBe(1);
    expect(report.actionable.count).toBe(0);
    const text = formatReport(report);
    expect(text).toMatch(/QUALIFIED/);
    expect(text).toMatch(/1 done ticket\(s\) examined/);
  });

  it('state (b): zero because nothing was examined at all — distinct message from state (a)', () => {
    const report = computeUatAuditReport({ tasks: [{ key: 'TASK-401', status: 'todo' }] });
    expect(report.examined_done_count).toBe(0);
    const text = formatReport(report);
    expect(text).toMatch(/no done tickets on the board to examine/);
    expect(text).not.toMatch(/QUALIFIED/);
  });

  it('state (c): a board read failure is a distinct code, never a qualified zero', () => {
    expect(() => readBoardTasks(join(REPO_ROOT, 'this-directory-does-not-exist-task-223'))).toThrow(
      /could not read/,
    );
  });

  it('an empty tasks array is state (b), not an exception — the two must not be conflated', () => {
    expect(() => computeUatAuditReport({ tasks: [] })).not.toThrow();
    expect(computeUatAuditReport({ tasks: [] }).examined_done_count).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Live-repo sensor (AC1's "corre sobre el board real de este repo", and a
// permanent regression gate for AC6/AC2 going forward): the real board's
// actionable count must stay at 0 — a future non-zero value here IS the
// regression this whole ticket exists to catch.
// ---------------------------------------------------------------------------

function loadAllTasks() {
  const tasksDir = join(REPO_ROOT, 'tasks');
  const files = readdirSync(tasksDir).filter((f) => TASK_FILENAME_RE.test(f));
  return files.map((f) => JSON.parse(readFileSync(join(tasksDir, f), 'utf8')));
}

// TASK-247: the fast-tier sensor scopes to needsUat (the same union
// checkUatGuard / bin/ci-uat-gate.js enforce), via computeUatGateReport (which applies it as filterFn). The
// broad debt view stays in bin/audit-uat.js (see docs/uat-baseline.md).
function sensorActionableKeys(tasks) {
  const report = computeUatGateReport({ tasks });
  return { report, keys: report.actionable.tickets.map((t) => t.key) };
}

describe('uat-audit sensor — the real board has zero actionable (post-cutoff) violations among tickets that needed UAT', () => {
  it('no_done_ticket_that_needed_uat_closed_after_the_cutoff_is_missing_a_valid_uat_verdict', () => {
    const all = loadAllTasks();
    const { report, keys } = sensorActionableKeys(all);
    expect(
      keys,
      `${report.actionable.count} ticket(s) needing UAT closed after ${CUTOFF} are missing a valid uat `
        + `verdict per the current hasRecordedUatVerdict check — see docs/uat-baseline.md: `
        + describeFlagged(report.actionable.tickets, all),
    ).toEqual([]);
  });

  // Prevents the sensor going silent: a ticket that required UAT (requires_uat
  // true, or uat-only without the flag) closed with no verdict slipping through
  // unnamed, while tests-after tickets that never needed one stay out.
  it('sensor_names_requires_uat_and_uat_only_post_cutoff_tickets_but_not_tests_after', () => {
    const { keys } = sensorActionableKeys([
      doneTask({ key: 'TASK-501', requires_uat: true, updated_at: '2026-10-01T00:00:00Z' }),
      doneTask({ key: 'TASK-502', verification_tier: 'uat-only', updated_at: '2026-10-01T00:00:00Z' }),
      doneTask({ key: 'TASK-503', requires_uat: false, updated_at: '2026-10-01T00:00:00Z' }),
      doneTask({ key: 'TASK-504', updated_at: '2026-10-01T00:00:00Z' }),
    ]);
    expect(keys).toEqual(['TASK-501', 'TASK-502']);
  });
});

// Harm: a mislabelled reason sends the reader of a red sensor to the wrong rule.
describe('TASK-249 CU4 — whyNeededUat labels', () => {
  it('labels_uat_only_tier_and_requires_uat_flag', () => {
    expect(whyNeededUat({ verification_tier: 'uat-only' })).toBe('uat-only');
    expect(whyNeededUat({ verification_tier: 'tests-after', requires_uat: true })).toBe('requires_uat: true');
    expect(whyNeededUat({ verification_tier: 'uat-only', requires_uat: true })).toBe('uat-only, requires_uat: true');
    expect(whyNeededUat({ verification_tier: 'tests-after' })).toBe('not needsUat (unexpected)');
    expect(whyNeededUat(undefined)).toBe('not needsUat (unexpected)');
    expect(describeFlagged([{ key: 'TASK-1' }, { key: 'TASK-9' }], [{ key: 'TASK-1', verification_tier: 'uat-only' }]))
      .toBe('TASK-1 (needed UAT: uat-only), TASK-9 (needed UAT: not needsUat (unexpected))');
  });
});

// Harm: prevents the audit and the gate from disagreeing on which tickets are violations.
describe('TASK-249 M-1 — gate violations are derived from computeUatGateReport', () => {
  const post = { status: 'done', acceptance_criteria: ['a'], comments: [], updated_at: '2026-12-01T00:00:00Z' };
  it('duplicate_keys_and_mixed_board_match_the_gate', () => {
    const dup = [
      { ...post, key: 'TASK-1', verification_tier: 'tests-after', requires_uat: true },
      { ...post, key: 'TASK-1', verification_tier: 'tests-after' },
    ];
    const gateKeys = computeUatGateReport({ tasks: dup }).actionable.tickets.map((t) => t.key);
    expect(gateKeys).toEqual(['TASK-1']);
    expect(gateViolationKeys(computeUatAuditReport({ tasks: dup }), dup)).toEqual(gateKeys);

    const mixed = [{ ...post, key: 'TASK-2', verification_tier: 'uat-only' }, { ...post, key: 'TASK-3', verification_tier: 'tests-after' }];
    const mr = computeUatAuditReport({ tasks: mixed });
    expect(formatReport(mr, gateViolationKeys(mr, mixed))).toContain('The rest are NOT violations.');
    const all = [mixed[0]];
    const ar = computeUatAuditReport({ tasks: all });
    expect(formatReport(ar, gateViolationKeys(ar, all))).not.toContain('The rest are NOT violations.');
  });
});

// TASK-248 CU2/CU5 — closed_at is the close instant; updated_at only a fallback.
// Harm: a comment on an old done ticket (updated_at refreshed) would be audited
// as closed after the cutoff and turn CI red.
describe('TASK-248 closed_at as the close instant', () => {
  const mk = (extra) => ({ key: 'TASK-900', status: 'done', verification_tier: 'uat-only', acceptance_criteria: ['a'], comments: [], ...extra });
  it('closed_at_wins_over_a_refreshed_updated_at_and_absent_falls_back', () => {
    const r = computeUatAuditReport({ tasks: [
      mk({ key: 'TASK-901', closed_at: '2026-06-16T00:00:00Z', updated_at: '2026-12-09T00:00:00Z' }),
      mk({ key: 'TASK-902', updated_at: '2026-12-09T00:00:00Z' }),
    ] });
    expect(r.baseline.tickets.map((t) => t.key)).toEqual(['TASK-901']);
    expect(r.actionable.tickets.map((t) => t.key)).toEqual(['TASK-902']);
  });
  // Harm: prevents a malformed closed_at from hiding a post-cutoff close with no UAT verdict in the baseline.
  it('unparseable_closed_at_falls_back_to_updated_at_and_stays_actionable', () => {
    for (const bad of ['', ' ', 'not-a-date', '2026-11-20T23:59:60Z']) {
      const r = computeUatAuditReport({ tasks: [mk({ closed_at: bad, updated_at: '2026-12-09T00:00:00Z' })] });
      expect(r.actionable.tickets.map((t) => t.key), JSON.stringify(bad)).toEqual(['TASK-900']);
    }
  });
});

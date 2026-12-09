// tests/e2e/closed-at.spec.js
// TASK-248 — closed_at locks (CU1-CU5). Real disk I/O, hence e2e tier.
// Harm lines are on each spec.
import { afterAll, describe, expect, it } from 'vitest';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PROD, makeRepoSkeleton } from '../helpers/fixtures.js';
import { makeTmpDir, cleanupAll } from '../helpers/tmpRepo.js';

afterAll(cleanupAll);

const read = (dir, key) => JSON.parse(readFileSync(join(dir, 'tasks', `${key}.json`), 'utf8'));

async function newBoard(label) {
  const { createTask, transitionStatus } = await import(PROD.taskStore);
  const dir = makeTmpDir(label);
  makeRepoSkeleton(dir, {});
  const { key } = await createTask({
    repoRoot: dir, title: 't', description: 'd', acceptance_criteria: ['a'],
    priority: 'medium', verification_tier: 'tests-after', now: () => '2026-10-01T00:00:00Z',
  });
  await transitionStatus({ repoRoot: dir, key, status: 'in_progress', now: () => '2026-10-01T01:00:00Z' });
  await transitionStatus({ repoRoot: dir, key, status: 'in_review', now: () => '2026-10-01T02:00:00Z' });
  return { dir, key, transitionStatus };
}

describe('TASK-248 closed_at', () => {
  // Harm: a close with no closed_at leaves auditors reading updated_at, the
  // exact proxy that a later comment corrupts.
  it('CU1_close_writes_closed_at_and_CU2_comment_does_not_move_it', async () => {
    const { appendComment } = await import(PROD.taskStore);
    const { dir, key, transitionStatus } = await newBoard('ca-cu1');
    await transitionStatus({ repoRoot: dir, key, status: 'done', exception: { author: 'orchestrator', reason: 'closed_at lock test' }, now: () => '2026-10-02T00:00:00Z' });
    expect(read(dir, key).closed_at).toBe('2026-10-02T00:00:00Z');
    await appendComment({ repoRoot: dir, key, author: 'orchestrator', body: 'later note', now: () => '2026-12-01T00:00:00Z' });
    const after = read(dir, key);
    expect(after.updated_at).toBe('2026-12-01T00:00:00Z');
    expect(after.closed_at).toBe('2026-10-02T00:00:00Z');
  });

  // Harm: prevents every future closeTask close from silently falling back to
  // updated_at, which re-opens the WG247-01 bug (a later comment moves the close date).
  it('CU1_closeTask_writes_closed_at_and_CU2_later_comment_does_not_move_it', async () => {
    const { closeTask, appendComment } = await import(PROD.taskStore);
    const { deliveryBody } = await import('../helpers/deliveryBody.js');
    const { dir, key } = await newBoard('ca-closetask');
    await appendComment({ repoRoot: dir, key, author: 'reviewer', body: 'APPROVE.', now: () => '2026-10-01T03:00:00Z' });
    await closeTask({
      repoRoot: dir, key,
      comment: { author: 'orchestrator', body: deliveryBody({ ticket: key }) },
      linked_commits: ['abc1234'],
      commitVerifier: (_r, shas) => ({ checked: true, reason: null, commits: shas.map((sha) => ({ sha, state: 'verified', reason: null })) }),
      now: () => '2026-10-05T00:00:00Z',
    });
    expect(read(dir, key).status).toBe('done');
    expect(read(dir, key).closed_at).toBe('2026-10-05T00:00:00Z');
    await appendComment({ repoRoot: dir, key, author: 'orchestrator', body: 'later note', now: () => '2026-12-01T00:00:00Z' });
    expect(read(dir, key).closed_at).toBe('2026-10-05T00:00:00Z');
  });

  // Harm: a re-closed ticket keeping the old instant would be audited as
  // closed earlier than it really was (hides a post-cutoff close).
  it('CU3_reclose_after_leaving_done_records_new_closed_at', async () => {
    const { dir, key, transitionStatus } = await newBoard('ca-cu3');
    const ex = { author: 'orchestrator', reason: 'closed_at lock test' };
    await transitionStatus({ repoRoot: dir, key, status: 'done', exception: ex, now: () => '2026-10-02T00:00:00Z' });
    await transitionStatus({ repoRoot: dir, key, status: 'in_progress', now: () => '2026-10-03T00:00:00Z' });
    expect(read(dir, key).closed_at).toBeUndefined();
    await transitionStatus({ repoRoot: dir, key, status: 'done', exception: ex, now: () => '2026-10-04T00:00:00Z' });
    expect(read(dir, key).closed_at).toBe('2026-10-04T00:00:00Z');
  });

  // Harm: a non-idempotent or content-changing backfill would corrupt the
  // done tickets' files (refreshed updated_at moves every close date).
  it('CU4_backfill_adds_only_closed_at_and_is_idempotent', async () => {
    const { backfillClosedAt } = await import('../../scripts/backfill-closed-at.mjs');
    const { dir, key, transitionStatus } = await newBoard('ca-cu4');
    await transitionStatus({ repoRoot: dir, key, status: 'done', exception: { author: 'orchestrator', reason: 'x' }, now: () => '2026-10-02T00:00:00Z' });
    const f = join(dir, 'tasks', `${key}.json`);
    const t = JSON.parse(readFileSync(f, 'utf8'));
    const { closed_at, ...legacy } = t;
    writeFileSync(f, JSON.stringify(legacy, null, 2) + '\n');
    expect(await backfillClosedAt(dir)).toEqual([key]);
    expect(read(dir, key)).toEqual({ ...legacy, closed_at: legacy.updated_at });
    expect(await backfillClosedAt(dir)).toEqual([]);
  });
});

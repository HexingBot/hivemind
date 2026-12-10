// TASK-262 — Windows lock-open EPERM during contention (found in TASK-227).
// openSync(O_CREAT|O_EXCL) on a lock path a sibling has just unlinked can fail
// with EPERM instead of EEXIST on Windows; acquireTasksLock used to rethrow it raw.
// The fault is injected by wrapping node:fs openSync, because real contention only
// hits it ~1% of the time.

import { describe, it, expect, afterAll, vi } from 'vitest';
import { readFileSync, writeFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';

import { makeRepoSkeleton } from '../helpers/fixtures.js';
import { makeTmpDir, cleanupAll } from '../helpers/tmpRepo.js';

const inject = vi.hoisted(() => ({ fail: 0, always: false, calls: 0, renameFail: false, renameCalls: 0 }));

vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    renameSync(from, to) {
      if (inject.renameFail && String(from).endsWith('.mutate.lock')) {
        inject.renameCalls += 1;
        // Safety valve: unfixed code busy-spins here with no sleep/deadline; fail fast instead of hanging.
        if (inject.renameCalls > 100000) throw new Error('SPIN: reclaim loop never slept or gave up');
        const e = new Error(`EPERM: operation not permitted, rename '${from}'`);
        e.code = 'EPERM';
        e.syscall = 'rename';
        throw e;
      }
      return real.renameSync(from, to);
    },
    openSync(path, ...rest) {
      if (String(path).endsWith('.mutate.lock') && (inject.always || inject.fail > 0)) {
        inject.calls += 1;
        if (!inject.always) inject.fail -= 1;
        const e = new Error(`EPERM: operation not permitted, open '${path}'`);
        e.code = 'EPERM';
        e.syscall = 'open';
        throw e;
      }
      return real.openSync(path, ...rest);
    },
  };
});

const { appendComment } = await import('../../src/task-store.js');

afterAll(cleanupAll);

function task() {
  return {
    key: 'TASK-001', title: 't', description: 'd', acceptance_criteria: ['x'], status: 'todo',
    priority: 'medium', labels: [], assignee: null, depends_on: [], linked_commits: [],
    linked_prs: [], comments: [], created_at: '2026-09-16T00:00:00Z',
    updated_at: '2026-09-16T00:00:00Z', jira_key: null, verification_tier: 'tests-after',
  };
}

describe('TASK-262 lock-open EPERM', () => {
  // Harm prevented: a legitimate concurrent writer is handed a raw EPERM
  // (indistinguishable from a real permission error) and its comment is dropped.
  it('transient_EPERM_on_lock_open_is_retried_and_the_comment_lands', async () => {
    const repoRoot = makeTmpDir('af-ts262-transient');
    makeRepoSkeleton(repoRoot, { tasks: { 'TASK-001': task() } });
    inject.always = false; inject.fail = 3; inject.calls = 0;
    await appendComment({ repoRoot, key: 'TASK-001', author: 'developer', body: 'survives-eperm' });
    expect(inject.calls).toBe(3);
    const onDisk = JSON.parse(readFileSync(join(repoRoot, 'tasks', 'TASK-001.json'), 'utf8'));
    expect(onDisk.comments.map((c) => c.body)).toEqual(['survives-eperm']);
  });

  // Harm prevented: a genuine permission failure being retried forever (hang) or
  // swallowed as a lock timeout, hiding a broken tasks/ directory from the caller.
  it('persistent_EPERM_with_no_contending_lock_fails_as_EPERM_in_bounded_time', async () => {
    const repoRoot = makeTmpDir('af-ts262-real');
    makeRepoSkeleton(repoRoot, { tasks: { 'TASK-001': task() } });
    inject.always = true; inject.calls = 0;
    const t0 = Date.now();
    let err;
    try {
      await appendComment({ repoRoot, key: 'TASK-001', author: 'developer', body: 'nope' });
    } catch (e) { err = e; } finally { inject.always = false; }
    expect(err && err.code).toBe('EPERM');
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(inject.calls).toBeGreaterThan(1);
    expect(inject.calls).toBeLessThan(200);
  });

  // Harm prevented: a stale lock that cannot be reclaimed because of a real permission
  // failure made every writer busy-spin forever (100% CPU, no error, caller hung).
  it('stale_lock_reclaim_rename_EPERM_fails_as_EPERM_in_bounded_time_without_spinning', async () => {
    const repoRoot = makeTmpDir('af-ts262-reclaim');
    makeRepoSkeleton(repoRoot, { tasks: { 'TASK-001': task() } });
    const lock = join(repoRoot, 'tasks', '.mutate.lock');
    writeFileSync(lock, 'dead-holder\n');
    const old = new Date(Date.now() - 60000);
    utimesSync(lock, old, old);
    inject.renameFail = true; inject.renameCalls = 0;
    const t0 = Date.now();
    let err;
    try {
      await appendComment({ repoRoot, key: 'TASK-001', author: 'developer', body: 'nope' });
    } catch (e) { err = e; } finally { inject.renameFail = false; }
    expect(err && err.code).toBe('EPERM');
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(inject.renameCalls).toBeLessThan(500);
  });
});

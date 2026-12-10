// tests/e2e/source-tier-creation-paths.spec.js
// TASK-254 — every ticket-creation path either lets the caller set source_tier
// or surfaces the createTask warning; none blocks on a missing tier (CU6 is
// asserted inside CU3/CU4/CU5: the ticket exists in each warn-only case).

import { describe, it, expect, afterAll, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { makeRepoSkeleton } from '../helpers/fixtures.js';
import { makeTmpDir, cleanupAll } from '../helpers/tmpRepo.js';
import { REPO_ROOT } from '../helpers/repoRoot.js';
import { seedBacklog } from '../../src/backlog-seeder.js';
import { createBoardServer } from '../../src/task-board.js';

afterAll(cleanupAll);

const CLI = join(REPO_ROOT, 'bin', 'new-task.js');
const CAL = join(REPO_ROOT, 'bin', 'check-calibration.js');
const BASE = ['--title', 'T', '--description', 'd', '--ac', 'a', '--priority', 'low'];

function run(args, cwd) {
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}
const taskFiles = (dir) => readdirSync(join(dir, 'tasks')).filter((n) => /^TASK-\d+\.json$/.test(n));

describe('TASK-254 source_tier on every creation path', () => {
  // CU1. Harm: CLI tickets are born failing check:calibration with no way to fix it at creation.
  it('CU1: new-task --source-tier T1 stores the tier, passes check:calibration, no warning', () => {
    const dir = makeTmpDir('st254-cu1');
    makeRepoSkeleton(dir, {});
    const r = run([...BASE, '--source-tier', 'T1'], dir);
    expect(r.status).toBe(0);
    expect(r.stderr).not.toMatch(/source_tier/);
    const f = join(dir, 'tasks', taskFiles(dir)[0]);
    expect(JSON.parse(readFileSync(f, 'utf8')).source_tier).toBe('T1');
    const cal = spawnSync(process.execPath, [CAL, f], { encoding: 'utf8' });
    expect(cal.status, cal.stdout + cal.stderr).toBe(0);
  });

  // CU2. Harm: a typo'd tier (T9) silently creating a ticket that fails schema/calibration later.
  it('CU2: invalid --source-tier exits non-zero, names the valid values, creates no ticket', () => {
    const dir = makeTmpDir('st254-cu2');
    makeRepoSkeleton(dir, {});
    const r = run([...BASE, '--source-tier', 'T9'], dir);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/T1, T2, T3, T4, TX/);
    expect(taskFiles(dir)).toHaveLength(0);
  });

  // CU3 + CU6. Harm: the missing-tier advisory pointing at a flag that does not exist / blocking creation.
  it('CU3/CU6: without the flag the ticket is created and the warning names --source-tier', () => {
    const dir = makeTmpDir('st254-cu3');
    makeRepoSkeleton(dir, {});
    const r = run(BASE, dir);
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/--source-tier/);
    expect(taskFiles(dir)).toHaveLength(1);
  });

  // M-1. Harm: --source-tier TX silently creating a ticket check:calibration then rejects.
  it('M-1: new-task --source-tier TX creates the ticket but warns that calibration rejects TX', () => {
    const dir = makeTmpDir('st254-tx');
    makeRepoSkeleton(dir, {});
    const r = run([...BASE, '--source-tier', 'TX'], dir);
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/TX[\s\S]*check:calibration/);
    expect(taskFiles(dir)).toHaveLength(1);
  });

  // CU4. Harm: seeded tickets silently failing check:calibration with zero output.
  it('CU4: seedBacklog reports the missing-source_tier warning per ticket and still seeds', async () => {
    const dir = makeTmpDir('st254-cu4');
    makeRepoSkeleton(dir, {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { created, warnings } = await seedBacklog({
      repoRoot: dir, answers: { primary_use_cases: ['other'] },
    });
    expect(created.length).toBeGreaterThan(0);
    expect(warnings.map((w) => w.key).sort()).toEqual([...created].sort());
    expect(warnings[0].warning).toMatch(/source_tier/);
    expect(warnings[0].warning).toContain(`tasks/${warnings[0].key}.json`);
    // The user-visible stderr line (not just the return value) starts with the key.
    expect(errSpy.mock.calls.map((c) => c.join(' ')).some((l) => l.startsWith(warnings[0].key) && /source_tier/.test(l))).toBe(true);
    errSpy.mockRestore();
  });

  // CU5. Harm: board-created tickets can neither carry a tier nor tell the user one is missing.
  it('CU5: board POST accepts source_tier; without it the response carries the warning; UI shows it', async () => {
    const dir = makeTmpDir('st254-cu5');
    makeRepoSkeleton(dir, {});
    const server = createBoardServer({ repoRoot: dir });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const post = (extra) => fetch(`${base}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'B', priority: 'low', ...extra }),
      }).then(async (r) => ({ status: r.status, body: await r.json() }));

      const withTier = await post({ source_tier: 'T2' });
      expect(withTier.status).toBe(201);
      expect(withTier.body.warnings).toEqual([]);
      expect(JSON.parse(readFileSync(join(dir, 'tasks', `${withTier.body.key}.json`), 'utf8')).source_tier).toBe('T2');

      // TX is schema-valid but check:calibration rejects it: the response must say so.
      const tx = await post({ source_tier: 'TX' });
      expect(tx.status).toBe(201);
      expect(tx.body.warnings.join(' ')).toMatch(/TX[\s\S]*check:calibration/);

      const without = await post({});
      expect(without.status).toBe(201);
      expect(without.body.warnings.join(' ')).toMatch(/source_tier/);

      const html = await fetch(`${base}/`).then((r) => r.text());
      expect(html).toContain('id="nt-source-tier"');
      expect(html).toContain('data.warnings');
      // Warning rendered via textContent in the neutral notice style, not the error box.
      expect(html).toMatch(/ntError\.className = 'notice';\s*ntError\.textContent = data\.key/);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});

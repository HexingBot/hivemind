// TASK-228 follow-up: --record-spawn must not fall through to the wizard epilogue.
// Harm prevented: a false "PROJECT.md written" / "state/sessions/null" line tells the
// orchestrator init mutated PROJECT.md or minted a session bundle when it did neither.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT } from '../helpers/repoRoot.js';

describe('--record-spawn stdout', () => {
  it('prints one JSON line, no wizard epilogue, PROJECT.md untouched', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rs-'));
    try {
      const md = '---\nname: x\n---\n# x\n';
      writeFileSync(join(dir, 'PROJECT.md'), md);
      mkdirSync(join(dir, 'state', 'sessions', 's1'), { recursive: true });
      writeFileSync(join(dir, 'state', 'session.json'), JSON.stringify({ schema_version: 2, active_session_id: 's1', updated_at: '2026-01-01T00:00:00Z' }));
      writeFileSync(join(dir, 'state', 'sessions', 's1', 'session.json'), '{}');
      const r = spawnSync(process.execPath, [join(REPO_ROOT, 'bin', 'init.js'), '--record-spawn', 'a1b2c3', 'TASK-228'], {
        cwd: dir, env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8', timeout: 60000,
      });
      const diag = `exit=${r.status}\n${r.stdout}\n${r.stderr}`;
      expect(r.status, diag).toBe(0);
      expect(r.stdout, diag).not.toContain('PROJECT.md written');
      expect(r.stdout, diag).not.toContain('state/sessions/null');
      expect(r.stdout, diag).not.toContain('Next step:');
      expect(r.stdout.trim().split('\n'), diag).toHaveLength(1);
      expect(() => JSON.parse(r.stdout.trim()), diag).not.toThrow();
      expect(readFileSync(join(dir, 'PROJECT.md'), 'utf8')).toBe(md);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

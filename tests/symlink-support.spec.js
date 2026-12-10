// Harm prevented: a probe that leaks dirs, or that turns a non-capability error
// (ENOSPC, EBUSY...) into "no symlinks", would silently skip the TASK-236 guard
// tests on a capable machine, hiding a real guard regression.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { probeSymlinkSupport, skipUnlessSymlinks } from './helpers/symlinkSupport.js';

describe('symlink capability probe', () => {
  it('reports capability vs rethrows other errors, and cleans up its own dir', () => {
    const parent = mkdtempSync(join(tmpdir(), 'af-symprobe-parent-'));
    try {
      expect(typeof probeSymlinkSupport(parent).ok).toBe('boolean');
      const eperm = () => { throw Object.assign(new Error('x'), { code: 'EPERM' }); };
      expect(probeSymlinkSupport(parent, eperm)).toEqual({ ok: false, code: 'EPERM' });
      const enospc = () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }); };
      expect(() => probeSymlinkSupport(parent, enospc)).toThrow(/x/);
      expect(readdirSync(parent)).toEqual([]);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('skipUnlessSymlinks skips only when symlinks are unavailable', () => {
    const calls = [];
    const ctx = { task: { name: 't' }, skip: (r) => calls.push(r) };
    skipUnlessSymlinks(ctx, true, false);
    expect(calls).toEqual([]);
    skipUnlessSymlinks(ctx, false, false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/does not allow creating symlinks/);
    expect(() => skipUnlessSymlinks(ctx, false, true)).toThrow(/REQUIRE_SYMLINKS=1/);
    expect(calls).toHaveLength(1);
  });
});

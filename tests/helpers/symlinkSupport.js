// tests/helpers/symlinkSupport.js
// Capability probe: can THIS machine create symlinks? (Windows without
// Developer Mode/admin gets EPERM.) Detected once, by actually trying in a
// temp dir -- never by process.platform.
//
// Only a failure of the probe's own symlink creation can turn into a skip. A
// test that calls skipUnlessSymlinks(ctx) on a machine where symlinks work
// proceeds to its assertions unchanged, so a real guard failure is never hidden.

import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function probeSymlinkSupport() {
  let dir;
  try {
    dir = mkdtempSync(join(tmpdir(), 'af-symprobe-'));
    writeFileSync(join(dir, 'target.txt'), 'x', 'utf8');
    symlinkSync(join(dir, 'target.txt'), join(dir, 'link.txt'));
    return true;
  } catch {
    return false;
  } finally {
    if (dir) {
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  }
}

export const CAN_SYMLINK = probeSymlinkSupport();

export const SYMLINK_SKIP_REASON =
  'the environment does not allow creating symlinks (EPERM; on Windows enable Developer Mode)';

/** Call first in a symlink test: `it('...', async (ctx) => { skipUnlessSymlinks(ctx); ... })`. */
export function skipUnlessSymlinks(ctx) {
  if (CAN_SYMLINK) return;
  process.stderr.write(`SKIPPED (${ctx.task?.name ?? "symlink test"}): ${SYMLINK_SKIP_REASON}\n`);
  ctx.skip(SYMLINK_SKIP_REASON);
}

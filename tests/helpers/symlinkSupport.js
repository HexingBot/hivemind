// tests/helpers/symlinkSupport.js
// Capability probe: can THIS machine create symlinks? (Windows without
// Developer Mode/admin gets EPERM.) Detected once, by actually trying in a
// temp dir -- never by process.platform.
//
// Only a symlinkSync failure with a capability code can turn into a skip.
// mkdtemp/write errors (ENOSPC, EMFILE, EBUSY...) and any other symlink error
// propagate, so they can never silently skip guard tests on a capable machine.
// REQUIRE_SYMLINKS=1 turns a skip into a hard failure (for CI).

import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CAPABILITY_CODES = new Set(['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP']);

/** Returns { ok: true } or { ok: false, code }. Rethrows non-capability errors. */
export function probeSymlinkSupport(parentDir = tmpdir(), symlink = symlinkSync) {
  const dir = mkdtempSync(join(parentDir, 'af-symprobe-'));
  try {
    writeFileSync(join(dir, 'target.txt'), 'x', 'utf8');
    try {
      symlink(join(dir, 'target.txt'), join(dir, 'link.txt'));
      return { ok: true };
    } catch (err) {
      if (CAPABILITY_CODES.has(err && err.code)) return { ok: false, code: err.code };
      throw err;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
}

const PROBE = probeSymlinkSupport();
export const CAN_SYMLINK = PROBE.ok;

export function skipReason(code = PROBE.code) {
  return `the environment does not allow creating symlinks (${code || 'unknown'}; on Windows enable Developer Mode)`;
}

/** Call first in a symlink test: `it('...', async (ctx) => { skipUnlessSymlinks(ctx); ... })`. */
export function skipUnlessSymlinks(ctx, can = CAN_SYMLINK, require = process.env.REQUIRE_SYMLINKS === '1') {
  if (can) return;
  const reason = skipReason();
  if (require) {
    throw new Error(`REQUIRE_SYMLINKS=1 but ${reason}`);
  }
  process.stderr.write(`SKIPPED (${ctx.task?.name ?? 'symlink test'}): ${reason}\n`);
  ctx.skip(reason);
}

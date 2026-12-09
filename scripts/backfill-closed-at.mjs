#!/usr/bin/env node
// TASK-248 CU4 — one-time, idempotent data migration: give every status:"done"
// task file that lacks `closed_at` closed_at = its CURRENT updated_at.
// Touches nothing else in the file (no updated_at refresh, no comments) and
// does not touch tasks/index.json (it carries no closed_at). Writes go
// through src/atomic-write.js like every other task write.
//
// Usage: node scripts/backfill-closed-at.mjs [repoRoot]   (default: cwd)
import { readdirSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { atomicWriteFile } from '../src/atomic-write.js';

const TASK_RE = /^TASK-\d{3,}\.json$/;

export async function backfillClosedAt(repoRoot) {
  const dir = join(repoRoot, 'tasks');
  const changed = [];
  for (const name of readdirSync(dir).filter((n) => TASK_RE.test(n)).sort()) {
    const file = join(dir, name);
    const task = JSON.parse(readFileSync(file, 'utf8'));
    if (task.status !== 'done' || task.closed_at !== undefined) continue;
    if (typeof task.updated_at !== 'string') continue;
    // Text splice before the final brace, so the file's existing formatting
    // is preserved byte-for-byte (a JSON.stringify round-trip would reflow
    // every inline array and bury the one-line change in diff noise).
    const raw = readFileSync(file, 'utf8');
    const m = raw.match(/^([\s\S]*?)\r?\n\}(\r?\n)?$/);
    if (!m) throw new Error(`${name}: unexpected file shape, refusing to splice`);
    const next = `${m[1]},\n  "closed_at": ${JSON.stringify(task.updated_at)}\n}${m[2] ?? ''}`;
    if (!isDeepStrictEqual(JSON.parse(next), { ...task, closed_at: task.updated_at })) {
      throw new Error(`${name}: spliced result differs from expected, refusing to write`);
    }
    await atomicWriteFile(file, next);
    changed.push(task.key);
  }
  return changed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const changed = await backfillClosedAt(resolve(process.argv[2] ?? process.cwd()));
  console.log(JSON.stringify({ backfilled: changed.length, keys: changed }));
}

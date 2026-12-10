// Harm prevented: a probe that throws or leaks temp dirs would either crash
// every symlink-dependent spec at import time or leave junk on the machine,
// making the capability check itself a source of false failures.
import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { probeSymlinkSupport } from './helpers/symlinkSupport.js';

describe('symlink capability probe', () => {
  it('returns a boolean and cleans up its temp dir', () => {
    const count = () => readdirSync(tmpdir()).filter((n) => n.startsWith('af-symprobe-')).length;
    const before = count();
    expect(typeof probeSymlinkSupport()).toBe('boolean');
    expect(count()).toBe(before);
  });
});

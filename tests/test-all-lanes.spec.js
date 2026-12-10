import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// TASK-227. Harms prevented, one per spec below:
//  1. a renamed/typo'd serial-lane file, or a broad filter, would run the process-race specs in the
//     parallel lane (EPERM flakes) or re-run the whole e2e tier twice;
//  2. a flag's separate value (`--reporter json`, `--bail 1`) read as a path filter would silently
//     skip the serial lane, and selecting only serial files would fail on an empty parallel lane;
//  3. a run where no lane selected anything, or one lane failed, would read as a green gate.
const loadModule = () => import(new URL('../scripts/test-all.mjs', import.meta.url).href);
const out = (files, tests, failed = 0) =>
  ` Test Files  ${files} passed (${files})\n      Tests  ${failed ? `${failed} failed | ` : ''}${tests - failed} passed (${tests})\n`;

describe('scripts/test-all.mjs lanes', () => {
  it('serial files exist, are excluded from the parallel lane, and a broad filter never widens the serial lane', async () => {
    const { SERIAL_LANE, laneArgs } = await loadModule();
    for (const f of SERIAL_LANE) expect(existsSync(resolve(f))).toBe(true);
    const { parallel, serial } = laneArgs(['tests/e2e']);
    for (const f of SERIAL_LANE) expect(parallel[parallel.indexOf(f) - 1]).toBe('--exclude');
    expect(serial.filter((a) => a.startsWith('tests/'))).toEqual(SERIAL_LANE);
    expect(laneArgs(['tests/use-cases']).serial).toBeNull();
  });

  it('flag values are not filters, filters are normalised, and a serial-only selection skips the parallel lane', async () => {
    const { laneArgs, SERIAL_LANE } = await loadModule();
    const a = laneArgs(['--reporter', 'json', '--bail', '1', '-t', 'name', '--shard', '1/2']);
    expect(a.serial.filter((x) => x.startsWith('tests/'))).toEqual(SERIAL_LANE);
    expect(a.serial.join(' ')).toContain('--reporter json --bail 1 -t name --shard 1/2');
    expect(a.serial.indexOf('--shard')).toBeLessThan(a.serial.indexOf(SERIAL_LANE[0]));

    const b = laneArgs(['.\\tests\\e2e\\session-lock.spec.js:12']);
    expect(b.parallel).toBeNull();
    expect(b.serial.filter((x) => x.startsWith('tests/'))).toEqual(['tests/e2e/session-lock.spec.js']);
  });

  it('decide: one empty lane is ignored, no lane selecting anything fails, a failed lane fails the total', async () => {
    const { decide } = await loadModule();
    const ok = decide([{ name: 'parallel', code: 1, out: 'No test files found, exiting with code 1' }, { name: 'serial', code: 0, out: out(1, 4) }]);
    expect(ok.exitCode).toBe(0);
    expect(ok.lines.join('\n')).toContain('OVERALL: PASS');
    const none = decide([{ name: 'parallel', code: 1, out: 'No test files found' }], [{ name: 'serial', reason: 'x' }]);
    expect(none.exitCode).toBe(1);
    expect(none.lines.join('\n')).toContain('TEST_ALL_ZERO_SELECTION');
    const bad = decide([{ name: 'parallel', code: 1, out: out(3, 10, 2) }, { name: 'serial', code: 0, out: out(1, 4) }]);
    expect(bad.exitCode).toBe(1);
    expect(bad.lines.join('\n')).toContain('TOTAL: 4 files, 14 tests, 2 failed');
  });
});

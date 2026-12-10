import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// TASK-227. Harm prevented: a renamed/typo'd serial-lane file would silently run in the PARALLEL lane
// (where the process-race specs flake with EPERM under contention), and a broad path filter handed to
// the serial lane would re-run the whole e2e tier a second time.
const loadModule = () => import(new URL('../scripts/test-all.mjs', import.meta.url).href);

describe('scripts/test-all.mjs lanes', () => {
  it('every serial-lane file exists, is excluded from the parallel lane, and a broad filter never widens the serial lane', async () => {
    const { SERIAL_LANE, laneArgs } = await loadModule();
    for (const f of SERIAL_LANE) expect(existsSync(resolve(f))).toBe(true);

    const { parallel, serial } = laneArgs(['tests/e2e']);
    for (const f of SERIAL_LANE) {
      const i = parallel.indexOf(f);
      expect(parallel[i - 1]).toBe('--exclude');
    }
    expect(serial.filter((a) => a.startsWith('tests/'))).toEqual(SERIAL_LANE);
    expect(laneArgs(['tests/use-cases']).serial).toBeNull();
  });
});

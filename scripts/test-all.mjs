// TASK-227: `npm run test:all` / `npm run test:e2e` runner.
//
// Measured (Windows, 8 cores, 2026-12-10): the e2e tier's time is ~93-96% real execution (collect
// ~3-4%, process startup ~1%), so the lever is parallel forks, not merging spec files. Lane 1 runs
// everything except SERIAL_LANE with up to 4 forks (~250s -> ~115-140s for the e2e tier, identical
// test set). Lane 2 runs SERIAL_LANE alone in one fork: those specs race REAL child processes on a
// single lock/file and flaked under parallel CPU contention (task-store-concurrent-writers: EPERM
// instead of the typed E_TASK_MUTATION_LOCK_TIMEOUT; task-store-resilience: two-process createTask
// race at 2 and 8 forks). That is a real timing finding, so they are isolated, never skipped or
// loosened. vitest.config.all.js stays single-fork for test:changed / test:since.
// Extra args: see laneArgs.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const SERIAL_LANE = [
  'tests/e2e/task-store-concurrent-writers.spec.js',
  'tests/e2e/task-store-resilience.spec.js',
  'tests/e2e/task-store-hardening.spec.js',
  'tests/e2e/session-lock.spec.js',
  'tests/e2e/atomic-write.spec.js',
];
export const MAX_FORKS = 4;

export function laneArgs(extra = []) {
  // Flags go to both lanes; path filters go to the parallel lane as-is and narrow the serial lane
  // to the lane files they match (vitest ORs filters, so a broad filter would re-run everything).
  const flags = extra.filter((a) => a.startsWith('-'));
  const filters = extra.filter((a) => !a.startsWith('-'));
  const serialFiles = filters.length
    ? SERIAL_LANE.filter((f) => filters.some((p) => f.includes(p)))
    : SERIAL_LANE;
  const base = ['run', '--config', 'vitest.config.all.js'];
  return {
    parallel: [
      ...base,
      '--poolOptions.forks.singleFork=false',
      '--poolOptions.forks.minForks=1',
      `--poolOptions.forks.maxForks=${MAX_FORKS}`,
      ...SERIAL_LANE.flatMap((f) => ['--exclude', f]),
      ...extra,
    ],
    serial: serialFiles.length ? [...base, ...serialFiles, ...flags] : null,
  };
}

function main(argv = process.argv.slice(2)) {
  const lanes = laneArgs(argv);
  let code = 0;
  for (const [name, args] of Object.entries(lanes)) {
    if (!args) continue;
    process.stderr.write(`test:all lane "${name}"\n`);
    const r = spawnSync('vitest', args, { stdio: 'inherit', shell: true });
    if (r.error) {
      process.stderr.write(`test:all: failed to launch vitest: ${r.error.message}\n`);
      process.exit(1);
    }
    code = code || (r.status ?? 1);
  }
  process.exit(code);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();

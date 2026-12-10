// TASK-227: `npm run test:all` / `npm run test:e2e` runner.
//
// Measured (Windows, 8 cores, 2026-12-10): the e2e tier's time is ~93-96% real execution (collect
// ~3-4%, process startup ~1%), so the lever is parallel forks, not merging spec files. Lane
// "parallel" runs everything except SERIAL_LANE with up to 4 forks (~162s -> ~79s for the e2e tier,
// identical test set). Lane "serial" runs SERIAL_LANE alone in one fork: those specs race REAL child
// processes on a single lock/file and flaked under parallel CPU contention
// (task-store-concurrent-writers: EPERM instead of the typed E_TASK_MUTATION_LOCK_TIMEOUT;
// task-store-resilience: two-process createTask race at 2 and 8 forks). That is a real timing
// finding, so they are isolated, never skipped or loosened. vitest.config.all.js stays single-fork
// for test:changed / test:since. Counts in the final summary are summed across both lanes.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SERIAL_LANE = [
  'tests/e2e/task-store-concurrent-writers.spec.js',
  'tests/e2e/task-store-resilience.spec.js',
  'tests/e2e/task-store-hardening.spec.js',
  'tests/e2e/session-lock.spec.js',
  'tests/e2e/atomic-write.spec.js',
];
export const MAX_FORKS = 4;

// vitest flags whose value is a SEPARATE following token (`--reporter json`). `--flag=value` is one
// token and needs no entry. Unknown flags are treated as boolean; dotted option families
// (--poolOptions.*, --sequence.*, --coverage.*, ...) take a value.
const VALUE_FLAGS = new Set([
  '-t', '--testNamePattern', '--reporter', '--outputFile', '--shard', '--config', '-c',
  '--root', '-r', '--dir', '--pool', '--exclude', '--include', '--testTimeout',
  '--hookTimeout', '--project', '--workspace', '--environment', '--mode',
  '--maxWorkers', '--minWorkers',
]);
// Flags whose value is optional: only a purely numeric next token is their value.
const NUMERIC_VALUE_FLAGS = new Set(['--bail', '--retry']);

function takesValue(flag, next) {
  if (flag.includes('=')) return false;
  if (NUMERIC_VALUE_FLAGS.has(flag)) return /^\d+$/.test(next ?? '');
  if (VALUE_FLAGS.has(flag)) return true;
  // Unknown dotted option family: take the next token as a value unless it looks like a path.
  return /^--[A-Za-z]+\./.test(flag) && next !== undefined && !/[\\/]/.test(next) && !existsSync(next);
}

/** Split argv into flags (flag/value pairs kept together, in order) and path filters. */
export function parseArgs(argv = []) {
  const flags = [];
  const filters = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('-')) {
      flags.push(a);
      if (takesValue(a, argv[i + 1]) && i + 1 < argv.length) flags.push(argv[++i]);
    } else {
      filters.push(a);
    }
  }
  return { flags, filters };
}

/** Backslashes -> '/', drop leading './', drop a ':line' suffix (vitest accepts file:line). */
export function normaliseFilter(f) {
  return f.replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/:\d+$/, '');
}

/**
 * Decide which lanes run. A lane is null when it selects nothing. Filters are substring matches
 * (like vitest's); the parallel lane is skipped only when every filter is exactly a serial-lane
 * file, i.e. it can contain nothing.
 */
export function laneArgs(extra = []) {
  const { flags, filters: raw } = parseArgs(extra);
  const filters = raw.map(normaliseFilter);
  const serialFiles = filters.length
    ? SERIAL_LANE.filter((f) => filters.some((p) => f.includes(p)))
    : SERIAL_LANE;
  const parallelEmpty = filters.length > 0 && filters.every((p) => SERIAL_LANE.includes(p));
  const base = ['run', '--config', 'vitest.config.all.js'];
  return {
    parallel: parallelEmpty
      ? null
      : [
          ...base,
          '--poolOptions.forks.singleFork=false',
          '--poolOptions.forks.minForks=1',
          `--poolOptions.forks.maxForks=${MAX_FORKS}`,
          ...SERIAL_LANE.flatMap((f) => ['--exclude', f]),
          ...flags,
          ...filters,
        ],
    serial: serialFiles.length ? [...base, ...flags, ...serialFiles] : null,
  };
}

const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

/** Pull files/tests/failed counts out of a vitest run's text output. */
export function summarize(out) {
  const t = stripAnsi(out);
  // Empty only when vitest printed its own line-anchored notice AND no summary exists; a failing
  // test whose code frame merely quotes the string must not read as an empty lane.
  if (!/^\s*Test Files\s/m.test(t) && /^No test files found, exiting with code/m.test(t)) return { none: true };
  const grab = (label) => {
    const m = t.match(new RegExp(`^\\s*${label}\\s+(.*)$`, 'm'));
    if (!m) return null;
    const n = (word) => Number((m[1].match(new RegExp(`(\\d+) ${word}`)) || [0, 0])[1]);
    return { failed: n('failed'), passed: n('passed'), skipped: n('skipped'), total: Number((m[1].match(/\((\d+)\)/) || [0, 0])[1]) };
  };
  return { none: false, files: grab('Test Files'), tests: grab('Tests') };
}

/**
 * Pure decision: results = [{name, code, out}] for the lanes that ran, skipped = [{name, reason}].
 * Returns { lines, exitCode }. A lane that found no files is ignored unless NO lane found any,
 * which is a gate failure (TEST_ALL_ZERO_SELECTION), never a green.
 */
export function decide(results, skipped = []) {
  const lines = skipped.map((s) => `test:all lane "${s.name}" skipped: ${s.reason}`);
  let code = 0;
  let ranAny = false;
  const sum = { files: 0, tests: 0, failed: 0 };
  for (const r of results) {
    const s = summarize(r.out);
    if (s.none) {
      lines.push(`test:all lane "${r.name}": no test files selected`);
      continue;
    }
    ranAny = true;
    if (!s.files || !s.tests) {
      // No text summary (e.g. --reporter json): trust the exit code, counts are unavailable.
      lines.push(`test:all lane "${r.name}": exit ${r.code}, counts unavailable (no text summary)`);
      code = code || r.code;
      continue;
    }
    sum.files += s.files.total; sum.tests += s.tests.total; sum.failed += s.tests.failed;
    lines.push(`test:all lane "${r.name}": ${s.files.total} files, ${s.tests.total} tests, ${s.tests.failed} failed, ${s.tests.skipped} skipped (exit ${r.code})`);
    code = code || r.code;
  }
  if (!ranAny) {
    lines.push('TEST_ALL_ZERO_SELECTION: neither lane selected any test file — this is a gate FAILURE, not a green.');
    return { lines, exitCode: 1 };
  }
  lines.push(`test:all TOTAL: ${sum.files} files, ${sum.tests} tests, ${sum.failed} failed`);
  lines.push(code === 0 ? 'test:all OVERALL: PASS' : 'test:all OVERALL: FAIL');
  return { lines, exitCode: code === 0 ? 0 : 1 };
}

function runLane(name, args) {
  const require = createRequire(import.meta.url);
  const vitestBin = join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
  return new Promise((resolve, reject) => {
    let out = '';
    const child = spawn(process.execPath, [vitestBin, ...args], { stdio: ['inherit', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { out += d; process.stdout.write(d); });
    child.stderr.on('data', (d) => { out += d; process.stderr.write(d); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ name, code: code ?? 1, out }));
  });
}

async function main(argv = process.argv.slice(2)) {
  const lanes = laneArgs(argv);
  const results = [];
  const skipped = [];
  for (const [name, args] of Object.entries(lanes)) {
    if (!args) {
      skipped.push({ name, reason: 'no selected file belongs to this lane' });
      continue;
    }
    process.stderr.write(`test:all lane "${name}"\n`);
    try {
      results.push(await runLane(name, args));
    } catch (e) {
      process.stderr.write(`test:all: failed to launch vitest: ${e.message}\n`);
      process.exit(1);
    }
  }
  const { lines, exitCode } = decide(results, skipped);
  process.stderr.write(`\n${lines.join('\n')}\n`);
  process.exit(exitCode);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();

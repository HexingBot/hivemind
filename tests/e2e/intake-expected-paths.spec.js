// tests/e2e/intake-expected-paths.spec.js
// TASK-232 — the intake persists block 4 of the pedido (expected paths:
// main + alternative + failure) in PROJECT.md. One lock per approved case.
//
// CU1 harm: without it the paths of use die with the intake conversation and
//           the next session re-improvises the very input TASK-229 collects.
// CU2 harm: a second session that cannot read them back asks again / invents.
// CU3 harm: an older PROJECT.md (no field) becoming unreadable, or a re-run
//           of the intake rewriting an existing project.
// CU4 harm (invariant lock, green without the feature by design): the new
//           field leaking into primary_use_cases or changing the seeded backlog.
// CU5 harm: a skipped block being stored as invented paths, or silently lost.
// CU6 harm: the command doc / template promising persistence that does not
//           exist (an unbacked claim).

import { describe, it, expect, vi, afterAll } from 'vitest';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { PROD } from '../helpers/fixtures.js';
import { makeTmpDir, cleanupAll } from '../helpers/tmpRepo.js';
import { webSaasAnswers, makeScriptedPrompter } from '../helpers/scripted-prompter.js';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { REPO_ROOT } from '../helpers/repoRoot.js';

afterAll(cleanupAll);

const NOW = () => '2026-12-09T12:00:00Z';
const PATHS = {
  main: 'a customer subscribes and receives an invoice',
  alternatives: ['the customer switches to annual billing'],
  failures: ['the card is declined, customer notified'],
};

async function init(label, extra) {
  const { runInit } = await import(PROD.init);
  const repoDir = makeTmpDir(label);
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const result = await runInit({
      argv: [],
      answers: webSaasAnswers(extra),
      prompter: () => { throw new Error('prompter must not be called'); },
      repoRoot: repoDir,
      now: NOW,
    });
    return { repoDir, result, logs: logSpy.mock.calls.map((c) => c.join(' ')).join('\n') };
  } finally {
    logSpy.mockRestore();
  }
}

// Drive the real interactive wizard (no suppliedAnswers) with a scripted prompter.
async function wizard(label, blockAnswers) {
  const { runInit } = await import(PROD.init);
  const repoDir = makeTmpDir(label);
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await runInit({
      argv: [],
      prompter: makeScriptedPrompter(webSaasAnswers(blockAnswers)),
      repoRoot: repoDir,
      now: NOW,
    });
    return { repoDir, logs: logSpy.mock.calls.map((c) => c.join(' ')).join('\n') };
  } finally {
    logSpy.mockRestore();
  }
}

describe('TASK-232 — intake persists expected paths', () => {
  it('CU1+CU2: main/alternative/failure paths land in PROJECT.md and a later session reads them back', async () => {
    const { repoDir } = await init('af-ep-cu1', { expected_paths: PATHS });
    const text = readFileSync(join(repoDir, 'PROJECT.md'), 'utf8');
    expect(text).toContain('## Expected paths (main)');
    expect(text).toContain('## Expected paths (alternatives)');
    expect(text).toContain('## Expected paths (failures)');
    expect(text).not.toMatch(/^- expected_paths:/m); // not leaked into ## Stack
    const { readExpectedPaths } = await import(PROD.projectMd);
    expect(await readExpectedPaths({ repoRoot: repoDir })).toEqual({ status: 'present', paths: PATHS });
  });

  it('CU1 (wizard): the interactive wizard asks block 4 and persists it, and the summary shows it', async () => {
    const { repoDir, logs } = await wizard('af-ep-wiz1', {
      expected_main: PATHS.main,
      expected_alternatives: PATHS.alternatives.join('; '),
      expected_failures: PATHS.failures.join('; '),
    });
    const { readExpectedPaths } = await import(PROD.projectMd);
    expect(await readExpectedPaths({ repoRoot: repoDir })).toEqual({ status: 'present', paths: PATHS });
    expect(logs).toContain('Expected path (main)');
  });

  it('CU1 (write): multi-line entries are rejected, not silently truncated on read', async () => {
    const { normalizeExpectedPaths } = await import(PROD.projectMd);
    expect(() => normalizeExpectedPaths({ main: 'a', alternatives: ['x\ny'], failures: [] })).toThrow(/single-line/);
  });

  it('CU3: a real older PROJECT.md without the field stays readable and re-running the intake does not change it', async () => {
    const { readExpectedPaths } = await import(PROD.projectMd);
    const { runInit } = await import(PROD.init);
    const repoDir = makeTmpDir('af-ep-cu3');
    const old = '---\nname: old-project\n---\n\n# old-project\n\n## Stack\n\n- frontend_framework: react\n'; // pre-TASK-232 shape, no field
    expect(old).not.toContain('expected_paths');
    writeFileSync(join(repoDir, 'PROJECT.md'), old);
    expect(await readExpectedPaths({ repoRoot: repoDir })).toEqual({ status: 'absent', paths: null });

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    let result;
    try {
      result = await runInit({
        argv: [],
        answers: webSaasAnswers({ expected_paths: PATHS }),
        prompter: () => { throw new Error('prompter must not be called'); },
        repoRoot: repoDir,
        now: NOW,
      });
    } finally {
      logSpy.mockRestore();
    }
    expect(result.state).toBe('already_initialized');
    expect(readFileSync(join(repoDir, 'PROJECT.md'), 'utf8')).toBe(old);
  });

  it('CU4: primary_use_cases and the seeded backlog are identical with and without expected_paths', async () => {
    const { readProjectMd } = await import(PROD.projectMd);
    const a = await init('af-ep-cu4a', { expected_paths: PATHS });
    const b = await init('af-ep-cu4b', {});
    const titles = (dir) => readdirSync(join(dir, 'tasks'))
      .filter((f) => /^TASK-\d+\.json$/.test(f))
      .map((f) => JSON.parse(readFileSync(join(dir, 'tasks', f), 'utf8')).title)
      .sort();
    expect(titles(a.repoDir).length).toBeGreaterThan(0);
    expect(titles(a.repoDir)).toEqual(titles(b.repoDir));
    expect((await readProjectMd({ repoRoot: a.repoDir })).answers.primary_use_cases)
      .toEqual((await readProjectMd({ repoRoot: b.repoDir })).answers.primary_use_cases);
  });

  it('CU5: a skipped block is recorded as skipped, announced, and no paths are invented', async () => {
    const { repoDir, logs } = await init('af-ep-cu5', { expected_paths: 'skipped' });
    const text = readFileSync(join(repoDir, 'PROJECT.md'), 'utf8');
    expect(text).toMatch(/^expected_paths: skipped$/m);
    // harm: a skipped-block PROJECT.md rejected by schema consumers
    const { frontmatter } = await (await import(PROD.projectMd)).readProjectMd({ repoRoot: repoDir });
    const ajv = new Ajv({ strict: false, allErrors: true });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(readFileSync(join(REPO_ROOT, 'state', 'PROJECT.schema.json'), 'utf8')));
    expect(validate(frontmatter), JSON.stringify(validate.errors)).toBe(true);
    // wizard: Enter on all three records skipped and announces it
    const w = await wizard('af-ep-wiz5', {});
    expect(readFileSync(join(w.repoDir, 'PROJECT.md'), 'utf8')).toMatch(/^expected_paths: skipped$/m);
    expect(w.logs).toContain('expected_paths: skipped');
    expect(text).not.toContain('## Expected paths');
    expect(logs).toContain('expected_paths: skipped');
    const { readExpectedPaths } = await import(PROD.projectMd);
    expect(await readExpectedPaths({ repoRoot: repoDir })).toEqual({ status: 'skipped', paths: null });
  });

  it('CU6: command doc and template name the persisted structure and the skipped marker', () => {
    const cmd = readFileSync(join(REPO_ROOT, 'commands', 'init-project.md'), 'utf8');
    const tpl = readFileSync(join(REPO_ROOT, 'docs', 'PLANTILLA-PEDIDO.md'), 'utf8');
    for (const doc of [cmd, tpl]) {
      expect(doc).toContain('## Expected paths (');
      expect(doc).toContain('expected_paths: skipped');
    }
    expect(cmd).toContain('readExpectedPaths');
  });
});

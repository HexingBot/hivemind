import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TS, task, store, review, deliveryBody, tryIt } from './lib.mjs';
const K = 'TASK-903';
const coverage = { steps_reached: { reached: 5, total: 5, pct: 100 } };
const lint = { findings: [], usecase: 'UC-X', spec_version: 'v1' };
const status = { stop_reason: 'max_iterations', guard: { hits: [] } };
async function e2e(label, input, ac = ['CU1: principal', 'CU2: fallo']) {
  const dir = store(task(K, [review], { acceptance_criteria: ac }));
  const f = join(dir, 'in.json'); writeFileSync(f, JSON.stringify(input));
  let out;
  try { out = JSON.parse(execFileSync('node', ['H:/hivemind/bin/init.js', '--wrecker-record', f, '--ticket', K], { cwd: dir, env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop()); }
  catch (e) { console.log('CLI-FAIL', label, String(e.stderr || e.message).split('\n').find((l) => /Error/.test(l))?.slice(0, 200)); return; }
  console.log('ATACADO', label, JSON.stringify(out.wargaming.split('\n').find((l) => /^Atacado:/.test(l))));
  await TS.appendComment({ repoRoot: dir, key: K, author: 'orchestrator', body: out.wargaming });
  for (const h of out.high_markers) await TS.appendComment({ repoRoot: dir, key: K, author: 'orchestrator', body: h });
  // closing body block 3 just points at the comment
  await tryIt('  close ' + label, () => TS.closeTask({ repoRoot: dir, key: K, comment: { author: 'orchestrator', body: deliveryBody({ ticket: K, wargaming: '   - ver comentario [WARGAMING] (wrecker)\n   - Veredicto: PASS' }) }, linked_commits: ['abc1234'] }));
}
const spec = (uc, extra = {}) => ({ uc, spec_path: 'design/wargame/x.md', spec_version: 'v1', spec_sha256: 'ab', coverage, findings: [], not_running: [], paths_attacked: [{ flow: 'main', attacked: true, reached: true }, { flow: 'fallo', attacked: true, reached: false }], ...extra });
await e2e('skill mapped UC-1->CU1, UC-2 lint failed', { engine: 'wrecker', mode: 'full', random_seed: 7, version: '0.2.0', specs: [spec('UC-1'), spec('UC-2', { error: 'LINT_FAILED', problems: ['p'] })], case_map: { 'UC-1': 'CU1', 'UC-2': 'CU2' }, mapping: { blocking: [], questions: [] } });
await e2e('skill CU1 with a HIGH counterexample', { engine: 'wrecker', specs: [spec('CU1', { findings: [{ type: 'counterexample', stable_id: 'S-1', step: 2, explanation: 'x' }] }), spec('CU2')], mapping: { blocking: ['S-1'], questions: [] } });
await e2e('direct CU1 + CU2', { cases: [{ case: 'CU1', lint, spec_version: 'v1', status, path: 'main', coverage, findings: [] }, { case: 'CU2', lint, spec_version: 'v1', status, path: 'fallo', coverage, findings: [] }] });
await e2e('direct "CU 1" (spaced id)', { cases: [{ case: 'CU 1', lint, spec_version: 'v1', status, path: 'main', coverage, findings: [] }] });
await e2e('direct "CU-2"', { cases: [{ case: 'CU-2', lint, spec_version: 'v1', status, path: 'main', coverage, findings: [] }] });
await e2e('ticket CU10', { engine: 'wrecker', specs: [spec('CU10')], mapping: { blocking: [], questions: [] } }, ['CU10: diez']);

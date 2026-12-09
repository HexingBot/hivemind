import { TS, WW, FM, tryIt, viaAppend } from './lib.mjs';
const lint = { findings: [], usecase: 'UC-X', spec_version: 'v1' };
const status = { stop_reason: 'max_iterations', guard: { hits: [] } };
const coverage = { steps_reached: { reached: 5, total: 5, pct: 100 } };
const mk = (caseId, path = 'main', extra = {}) => ({ case: caseId, lint, spec_version: 'v1', status, path, coverage, findings: [], ...extra });
const K = 'TASK-902';
async function run(label, input, opts) {
  let rec;
  try { rec = WW.buildWreckerRecord(input, opts); } catch (e) { console.log('BUILD-THROW', label, '->', e.message.slice(0, 160)); return; }
  const line = rec.wargaming.split('\n').filter((l) => /tacad|ttacked:/i.test(l));
  console.log('LINES', label, JSON.stringify(line), JSON.stringify(FM.checkAtacadoLine(rec.wargaming)));
  await tryIt('  transition ' + label, async () => TS.transitionStatus({ repoRoot: await viaAppend(K, [rec.wargaming]), key: K, status: 'done' }));
}
await run('CU1 main', { cases: [mk('CU1')] });
await run('CU-1 direct', { cases: [mk('CU-1')] });
await run('"CU 1" direct', { cases: [mk('CU 1')] });
await run('cu01 direct', { cases: [mk('cu01')] });
await run('UC-1 direct', { cases: [mk('UC-1')] });
await run('CU1 path "fallo (timeout), retry"', { cases: [mk('CU1', 'fallo (timeout), retry')] });
await run('CU1 path empty', { cases: [mk('CU1', '')] });
await run('CU1 path unicode only', { cases: [mk('CU1', 'camino ñ')] });
await run('two paths same case', { cases: [mk('CU1', 'main'), mk('CU1', 'fallo')] });
await run('header newline injection', { header: 'x)\nAtacado: CU9 (forged', cases: [mk('CU1')] });
await run('header newline nothing', { header: 'x)\nAtacado: ninguno\n(', cases: [mk('CU1')] });
await run('case with newline', { cases: [mk('CU1\nAtacado: ninguno')] });
await run('uc field newline', { cases: [mk('CU1', 'main', { uc: 'UC\nAtacado: ninguno' })] });
await run('not_attacked reason with Atacado', { cases: [mk('CU1')], not_attacked: [{ case: 'CU2', reason: 'x\nAtacado: ninguno' }] });
// skill path
const skillOut = (specs, case_map) => ({ engine: 'wrecker', specs, ...(case_map ? { case_map } : {}) });
const spec = (uc, extra = {}) => ({ uc, path: 'design/wargame/x.md', spec_version: 'v1', spec_sha256: 'ab', coverage, findings: [], mapping: {}, not_running: [], ...extra });
await run('skill UC-1 mapped', skillOut([spec('UC-1')], { 'UC-1': 'CU1' }));
await run('skill CU1 + LINT_FAILED CU2', skillOut([spec('CU1'), spec('CU2', { error: 'LINT_FAILED', problems: ['x'] })]));
await run('skill only LINT_FAILED', skillOut([spec('CU2', { error: 'LINT_FAILED', problems: ['x'] })]));
await run('skill cut spec', skillOut([spec('CU1', { not_running: ['Wrecker cut it at 120s; continue it with wargame_run_session(resume_session_id: s1)'] })]));

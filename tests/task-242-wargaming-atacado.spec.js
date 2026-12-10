// TASK-242 — the [WARGAMING] record must carry a fixed-form "Atacado: CU<n> ..." line.
// Regression locks (tests-after). Each names the harm it prevents.
import { describe, it, expect, afterAll } from 'vitest';
import { makeRepoSkeleton } from './helpers/fixtures.js';
import { makeTmpDir, cleanupAll } from './helpers/tmpRepo.js';
import { deliveryBody } from './helpers/deliveryBody.js';
import { checkAtacadoLine } from '../src/finding-markers.js';
import { buildWreckerRecord } from '../src/wargame-wrecker.js';

afterAll(cleanupAll);

// TASK-240 round 17 (the b5-procedure probe, scratchpad gone): Wrecker not connected, nothing attacked.
const ROUND_17 = 'Wrecker no conectado: nothing was attacked. CU1..CU9 and their paths pending (path, camino, fallo, alternativo).';

function task(key, comments) {
  return {
    key, title: key, description: 'fixture', acceptance_criteria: ['a'], status: 'in_review',
    priority: 'medium', labels: [], assignee: null, depends_on: [], linked_commits: ['abc1234'], linked_prs: [],
    comments, created_at: '2026-07-01T00:00:00Z', updated_at: '2026-07-01T00:00:00Z',
    jira_key: null, verification_tier: 'tests-after',
  };
}
const c = (body, n = 1) => ({ author: 'orchestrator', at: `2026-12-09T00:0${n}:00Z`, body });
const review = { author: 'reviewer', at: '2026-12-09T00:00:00Z', body: 'APPROVE.' };

describe('TASK-242 — "Atacado:" line of the wargaming record', () => {
  // Harm: a record that says nothing was attacked (or has no structured line) closes the ticket as verified.
  it('CU1/CU3: a line naming attacked cases passes; missing, empty, "ninguno" (even listing pending CUs) and quoted lines are rejected with their own reason', () => {
    expect(checkAtacadoLine('engine: hivemind.\nAtacado: CU1 (principal, fallo), CU3 (alternativo)').ok).toBe(true);
    expect(checkAtacadoLine('   - Atacado: CU1 (path de fallo).').ok).toBe(true);
    expect(checkAtacadoLine(ROUND_17)).toEqual({ ok: false, reason: 'missing' });
    expect(checkAtacadoLine('Atacado:   ')).toEqual({ ok: false, reason: 'empty' });
    expect(checkAtacadoLine('Atacado: ninguno')).toEqual({ ok: false, reason: 'nothing' });
    expect(checkAtacadoLine('Atacado: ninguno (CU1..CU9 pendientes)')).toEqual({ ok: false, reason: 'nothing' });
    expect(checkAtacadoLine('Atacado: nada')).toEqual({ ok: false, reason: 'nothing' });
    expect(checkAtacadoLine('Atacado: los paths')).toEqual({ ok: false, reason: 'no-case' });
    // R-1 (review): the field is fixed-form BY SHAPE — prose that merely mentions a CU is rejected, whatever it says.
    // Harm: "Atacado: ningun caso (CU1..CU9 pendientes)" closes a ticket whose record says nothing was attacked.
    for (const v of [
      'Atacado: ningún caso (CU1..CU9 pendientes)', 'Atacado: ningun caso; CU1 pendiente',
      'Atacado: no se atacó nada. CU1..CU9 pendientes', 'Atacado: 0 casos (CU1 pendiente)',
      'Atacado: sin atacar; CU1 pendiente', 'Atacado: pendiente CU1', 'Atacado: (ninguno) CU1',
      'Atacado: — (CU1 pendiente)', 'Attacked: no cases, CU1 pending', 'Atacado: CU1..CU9 pendientes',
      'Atacado: CU1', 'Atacado: CU1 ()', 'Atacado: CU1 (a) y mas',
    ]) expect(checkAtacadoLine(v).ok, v).toBe(false);
    expect(checkAtacadoLine('la linea es `Atacado: CU1` o "Atacado: CU2"').ok).toBe(false);
    expect(checkAtacadoLine('Atacado: CU1 (x)\nAtacado: ninguno')).toEqual({ ok: false, reason: 'nothing' });
    // WG-03/04: the shape test sees the ORIGINAL value — a trailing quoted admission is rejected, quotes/backticks INSIDE the parens are fine.
    // Harm: 'Atacado: CU1 (principal) "no se pudo correr"' closed a ticket whose own line admits the run failed.
    expect(checkAtacadoLine('Atacado: CU1 (principal) "no se pudo correr"').ok).toBe(false);
    expect(checkAtacadoLine('Atacado: CU1 (principal) `pendiente`').ok).toBe(false);
    expect(checkAtacadoLine('Atacado: CU2 (`--wrecker-record`), CU3 ("fallo")').ok).toBe(true);
    expect(checkAtacadoLine('Atacado: CU1 (fallo (timeout))').ok).toBe(false);
    expect(checkAtacadoLine('"Atacado: CU1 (x)"').ok).toBe(false);
    // R-3/L-7. Harm: a quoted/fenced admission placed BEFORE the label or right after the colon was blanked away and the line passed.
    for (const v of ['Atacado: "ninguno, no se pudo correr nada" CU1 (x)', '"no se corrio nada." Atacado: CU1 (x)',
      'Atacado: `pendiente; nada corrio` CU1 (x)', 'Atacado: ```no se corrio``` CU1 (x)',
      'Atacado: ```\nno se corrio\n``` CU1 (x)', 'Atacado: CU1 (a ```\nnada\n``` b)']) expect(checkAtacadoLine(v).ok, v).toBe(false);
    expect(checkAtacadoLine('Atacado: CU3 ("nada atacado")').ok).toBe(true);
  });

  // Harm: the round-17 "nothing attacked" comment let TASK-240 close as verified (CU3).
  it('CU3: replaying round 17 as a [WARGAMING] comment is rejected with an error that says what is missing; a genuine record closes', async () => {
    const { transitionStatus, WargamingRecordError } = await import('../src/task-store.js');
    const bad = makeTmpDir('t242-bad');
    makeRepoSkeleton(bad, { tasks: { 'TASK-980': task('TASK-980', [review, c(`[WARGAMING] ${ROUND_17}`)]) } });
    const err = await transitionStatus({ repoRoot: bad, key: 'TASK-980', status: 'done' }).catch((e) => e);
    expect(err).toBeInstanceOf(WargamingRecordError);
    expect(err.message).toContain('has no "Atacado: CU<n> (...)" line');

    const good = makeTmpDir('t242-good');
    makeRepoSkeleton(good, { tasks: { 'TASK-981': task('TASK-981', [review, c('[WARGAMING] engine: hivemind.\nAtacado: CU1 (principal, fallo)')]) } });
    await expect(transitionStatus({ repoRoot: good, key: 'TASK-981', status: 'done' })).resolves.toBeUndefined();
  });

  // WG-01. Harm: closeTask skipped an invalid latest [WARGAMING] comment and closed on a valid block 3 (transitionStatus
  // rejected the same ticket), and a valid comment excused an "Atacado: ninguno" in block 3.
  it('WG-01: closeTask rejects an invalid latest [WARGAMING] comment even with a valid block 3, and an invalid block-3 line even with a valid comment; each error says where', async () => {
    const { closeTask, WargamingRecordError, DeliveryBodyError } = await import('../src/task-store.js');
    const close = (dir, key, wargaming) => closeTask({ repoRoot: dir, key, comment: { author: 'orchestrator', body: deliveryBody({ ticket: key, ...(wargaming ? { wargaming } : {}) }) }, linked_commits: ['abc1234'] }).catch((e) => e);
    const a = makeTmpDir('t242-wg01a');
    makeRepoSkeleton(a, { tasks: { 'TASK-984': task('TASK-984', [review, c(`[WARGAMING] ${ROUND_17}`)]) } });
    const e1 = await close(a, 'TASK-984'); // default deliveryBody block 3 is valid
    expect(e1).toBeInstanceOf(WargamingRecordError);
    expect(e1.message).toContain('COMMENT');
    const b = makeTmpDir('t242-wg01b');
    makeRepoSkeleton(b, { tasks: { 'TASK-985': task('TASK-985', [review, c('[WARGAMING] Atacado: CU1 (x)')]) } });
    const e2 = await close(b, 'TASK-985', '   - Atacado: ninguno');
    expect(e2).toBeInstanceOf(DeliveryBodyError);
    expect(e2.message).toContain('block "3. WARGAMING"');
    const ok = makeTmpDir('t242-wg01c');
    makeRepoSkeleton(ok, { tasks: { 'TASK-986': task('TASK-986', [review, c('[WARGAMING] Atacado: CU1 (x)')]) } });
    expect(await close(ok, 'TASK-986', '   - ver el comentario [WARGAMING]\n   - Veredicto: PASS')).not.toBeInstanceOf(Error);
  });

  // Harm: a closing body whose block 3 admits nothing was attacked closes the ticket as verified (CU4).
  it('CU4: a closing body whose block 3 says nothing was attacked is rejected when no valid [WARGAMING] comment exists', async () => {
    const { closeTask, DeliveryBodyError } = await import('../src/task-store.js');
    const dir = makeTmpDir('t242-body');
    makeRepoSkeleton(dir, { tasks: { 'TASK-982': task('TASK-982', [review]) } });
    const body = deliveryBody({ ticket: 'TASK-982', wargaming: `   - ${ROUND_17}\n   - Atacado: ninguno` });
    const err = await closeTask({ repoRoot: dir, key: 'TASK-982', comment: { author: 'orchestrator', body }, linked_commits: ['abc1234'] }).catch((e) => e);
    expect(err).toBeInstanceOf(DeliveryBodyError);
    expect(err.message).toContain('"Atacado:" line that says nothing was attacked');
  });

  // Harm: --wrecker-record output without the line (or listing not-attacked cases) cannot close, or closes claiming cases it never attacked (CU2).
  it('CU2: the Wrecker record carries an "Atacado:" line listing exactly the attacked cases, never the not_attacked ones', () => {
    const lint = { findings: [], usecase: 'UC-X', spec_version: 'v1' };
    const status = { stop_reason: 'max_iterations', guard: { hits: [] } };
    const coverage = { steps_reached: { reached: 5, total: 5, pct: 100 } };
    const { wargaming } = buildWreckerRecord({
      cases: [{ case: 'CU1', lint, spec_version: 'v1', status, path: 'main', coverage, findings: [] }],
      not_attacked: [{ case: 'CU2', reason: 'Wrecker cut it' }],
    });
    const line = wargaming.split('\n').find((l) => /^Atacado:/.test(l));
    expect(line).toBe('Atacado: CU1 (main)');
    expect(checkAtacadoLine(wargaming).ok).toBe(true);

    // WG-05/06. Harm: 'CU 1' printed as 'CU-1' (or 'UC-1' as is) gave a record that never closes with no warning, and a raw header newline forged an Atacado line.
    const one = (id, extra = {}) => buildWreckerRecord({ cases: [{ case: id, lint, spec_version: 'v1', status, path: 'main', coverage, findings: [] }], ...extra }).wargaming;
    for (const id of ['CU 1', 'CU-1', 'cu01']) expect(one(id)).toContain('\nAtacado: CU1 (main)');
    expect(() => one('UC-1')).toThrow(/not an approved-case id/);
    const forged = one('CU1', { header: 'x)\nAtacado: CU9 (forged' });
    expect(forged.split('\n').filter((l) => /^Atacado:/.test(l))).toEqual(['Atacado: CU1 (main)']);
  });
});

describe('TASK-242 CU6 — historical closes are not re-judged by the new line', () => {
  // Harm: flipping the 7 honest pre-TASK-242 closes to not-verified would make the audit cry wolf and bury a real failure.
  it('the audit judges a close dated before the cutoff by the old rule, and one on/after it by the Atacado rule', async () => {
    const { auditCloseVerification } = await import('../src/close-verification.js');
    const oldWarg = '   - Atacado CU1 y su path de fallo\n   - Sobrevivio: todo';
    const mk = (at) => ({
      ...task('TASK-983', [c('[WARGAMING] Atacado CU1 y su path de fallo'), { author: 'orchestrator', at, body: deliveryBody({ ticket: 'TASK-983', wargaming: oldWarg }) }]),
      status: 'done', linked_commits_verification: { state: 'verified', commits: [] },
    });
    const verifier = () => ({ commits: [{ sha: 'abc1234', state: 'found' }] });
    const before = auditCloseVerification(mk('2026-09-20T00:00:00Z'), { repoRoot: '.', commitVerifier: verifier });
    const after = auditCloseVerification(mk('2026-12-10T00:00:00Z'), { repoRoot: '.', commitVerifier: verifier });
    expect(before.reason).not.toBe('latest-wargaming-comment-invalid');
    expect(after.reason).toBe('latest-wargaming-comment-invalid');
  });
});

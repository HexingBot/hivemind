import { CV, task, deliveryBody, ROUND_17 } from './lib.mjs';
const nothing = '   - Wrecker no conectado, nada atacado, CU1..CU9 y sus paths pendientes';
const verifier = () => ({ commits: [{ sha: 'abc1234', state: 'found' }] });
for (const at of ['2026-12-08T23:59:59.999Z', '2026-12-09T00:00:00Z', '2026-12-08T20:00:00-05:00', '2026-12-08', 'Dec 8 2026', 'garbage', undefined, 1765238400000, '+275760-09-13T00:00:00Z', '2026-12-08T23:59:59+00:00 ']) {
  const t = { ...task('TASK-904', [{ author: 'orchestrator', at: '2026-12-01T00:00:00Z', body: ROUND_17 }, { author: 'orchestrator', at, body: deliveryBody({ ticket: 'TASK-904', wargaming: nothing }) }]), status: 'done', linked_commits_verification: { state: 'verified', commits: [] } };
  const r = CV.auditCloseVerification(t, { repoRoot: '.', commitVerifier: verifier });
  console.log(String(at).padEnd(30), r.status, r.reason || '');
}
